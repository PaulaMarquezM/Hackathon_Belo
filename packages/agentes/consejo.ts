import { z } from "zod";
import { propuestaSchema } from "../../apps/web/lib/contrato/schemas";
import type { Movimiento, Propuesta } from "../../apps/web/lib/contrato/types";
import {
  avisoRepartoIncompleto,
  calcularRepartoIngreso,
  detectarSuscripciones,
  propuestaDeIngreso,
  type DatosOperativos,
} from "./calculos";
import { generarConIA } from "./ia";

/**
 * Consejo de agentes: cuando entra un ingreso, el orquestador consulta a los cuatro
 * especialistas en lugar de elegir uno solo, y arma un plan con lo que cada uno dijo.
 *
 * - Los montos y las reservas salen de código. La IA solo elige entre redacciones ya
 *   calculadas, así que no puede inventar importes ni acciones.
 * - Seguridad y Suscripciones pueden pedir que se aparte plata. El orquestador la descuenta
 *   del excedente que proponía Ahorro.
 * - El resultado sigue siendo una propuesta: el motor la evalúa con tus reglas y vos confirmás.
 */

export type AgenteConsejo = "ahorro_inversion" | "seguridad" | "suscripciones" | "analista";
export type Postura = "propone" | "pide_reservar" | "avisa" | "sin_novedad";

export interface Opinion {
  agente: AgenteConsejo;
  postura: Postura;
  texto: string;
  /** USD que este agente pide dejar sin convertir. */
  reservaUsd: number;
  fuentes: string[];
}

export interface PasoPlan {
  agente: AgenteConsejo | "orquestador";
  texto: string;
}

export interface Consejo {
  ingresoId: string;
  opiniones: Opinion[];
  plan: PasoPlan[];
  veredicto: string;
  /** Lo que Ahorro quería convertir antes de escuchar al resto. */
  montoInicialUsd: number;
  /** Lo que queda después de las reservas. Es el monto de la propuesta. */
  montoFinalUsd: number;
  propuesta?: Propuesta;
}

const DIA = 24 * 60 * 60 * 1000;
const centavos = (valor: number) => Math.round((valor + Number.EPSILON) * 100);
const lista = (items: string[]) => new Intl.ListFormat("es-AR").format(items);
/** USD con centavos completos cuando los hay: "USD 64,30", "USD 180". */
const dinero = (valor: number) =>
  "USD " + new Intl.NumberFormat("es-AR", { minimumFractionDigits: Number.isInteger(valor) ? 0 : 2, maximumFractionDigits: 2 }).format(valor);

const instrucciones: Record<AgenteConsejo | "orquestador", string> = {
  ahorro_inversion:
    "Sos el agente de ahorro en un consejo de agentes. Elegí la redacción más clara. No recomiendes inversiones ni afirmes ejecución.",
  seguridad:
    "Sos el agente de seguridad en un consejo de agentes. Elegí la redacción más clara, sin juzgar fraude ni dar por congelada la tarjeta.",
  suscripciones:
    "Sos el agente de suscripciones en un consejo de agentes. Elegí la redacción más clara. Priorizá aumentos y el tope.",
  analista:
    "Sos el agente analista en un consejo de agentes. Elegí la redacción más clara para explicar el gasto.",
  orquestador:
    "Sos el orquestador que resume la decisión de un consejo de agentes. Elegí la redacción más clara. No prometas ejecutar nada.",
};

async function redactar(agente: AgenteConsejo | "orquestador", directa: string, detalle: string, sesion: string) {
  if (directa === detalle || detalle.length > 500) return directa;
  // Igual que en el chat: las dos opciones salen de hechos calculados y el schema no deja agregar otra.
  const schema = z.object({ texto: z.enum([directa, detalle]) }).strict();
  const { texto } = await generarConIA({
    uso: agente,
    sesion,
    schema,
    respaldo: { texto: directa },
    sistema: instrucciones[agente],
    contexto: JSON.stringify({ agente, opciones: [directa, detalle] }),
  });
  return texto;
}

function recientes(datos: DatosOperativos, dias: number) {
  const hasta = Date.parse(datos.al);
  const desde = hasta - dias * DIA;
  return (m: Movimiento) => {
    const fecha = Date.parse(m.fecha);
    return fecha >= desde && fecha <= hasta;
  };
}

/** Cálculo puro del consejo: qué opina cada agente y cuánto pide reservar. Sin IA. */
export function deliberar(ingreso: Movimiento, datos: DatosOperativos) {
  const enVentana = recientes(datos, 30);
  const porId = new Map(datos.movimientos.map((m) => [m.id, m]));

  // Ahorro: el reparto de siempre.
  const aviso = avisoRepartoIncompleto(datos);
  const reparto = aviso ? null : calcularRepartoIngreso(ingreso, datos);
  const base = aviso ? undefined : propuestaDeIngreso(ingreso, datos);
  const inicial = base ? base.monto : 0;
  const ahorro: Opinion = base
    ? {
        agente: "ahorro_inversion",
        postura: "propone",
        texto: "Quedan " + dinero(inicial) + " libres de este ingreso. Propongo pasarlos a USDC.",
        reservaUsd: 0,
        fuentes: [ingreso.id],
      }
    : {
        agente: "ahorro_inversion",
        postura: "sin_novedad",
        texto:
          aviso ??
          (reparto && !reparto.autorizada
            ? "No autorizaste USDC, así que no propongo convertir."
            : "Este ingreso no deja excedente para convertir."),
        reservaUsd: 0,
        fuentes: [ingreso.id],
      };

  // Seguridad: cobros dobles recientes apartan su monto; comercios nuevos solo avisan.
  const duplicados = datos.alertas.flatMap((a) => {
    const mov = a.tipo === "duplicado" ? porId.get(a.movimientoId) : undefined;
    return mov && enVentana(mov) && mov.moneda === "USD" ? [mov] : [];
  });
  const nuevos = datos.alertas.filter((a) => {
    const mov = a.tipo === "comercio_nuevo" ? porId.get(a.movimientoId) : undefined;
    return mov !== undefined && enVentana(mov);
  });
  const montoDuplicado = duplicados.reduce((s, m) => s + centavos(m.monto), 0) / 100;
  const seguridad: Opinion = duplicados.length
    ? {
        agente: "seguridad",
        postura: "pide_reservar",
        texto:
          (duplicados.length === 1
            ? duplicados[0].destino.slice(0, 60) + " te cobró dos veces " + dinero(duplicados[0].monto) + "."
            : duplicados.length + " cobros parecen duplicados (" + dinero(montoDuplicado) + ").") +
          " Pido dejar esa plata aparte hasta que lo revises.",
        reservaUsd: montoDuplicado,
        fuentes: duplicados.map((m) => m.id),
      }
    : nuevos.length
      ? {
          agente: "seguridad",
          postura: "avisa",
          texto:
            nuevos.length +
            (nuevos.length === 1 ? " cobro de un comercio nuevo" : " cobros de comercios nuevos") +
            " para revisar. No hace falta apartar plata.",
          reservaUsd: 0,
          fuentes: nuevos.map((a) => a.movimientoId),
        }
      : { agente: "seguridad", postura: "sin_novedad", texto: "No veo cobros raros en los últimos 30 días.", reservaUsd: 0, fuentes: [] };

  // Suscripciones: el exceso sobre el tope se aparta; un aumento solo avisa.
  const subs = detectarSuscripciones(datos, "USD");
  const aumento = subs.aumentos[0];
  const textoAumento = aumento
    ? aumento.actual.destino.slice(0, 40) + " subió " + aumento.porcentaje + "% (" + dinero(aumento.previo.monto) + " → " + dinero(aumento.actual.monto) + ")."
    : "";
  const suscripciones: Opinion = subs.exceso
    ? {
        agente: "suscripciones",
        postura: "pide_reservar",
        texto:
          "Este mes llevás " + dinero(subs.monto) + " en suscripciones y tu tope es " + dinero(subs.tope!) + ". " +
          (textoAumento ? textoAumento + " " : "") +
          "Pido apartar los " + dinero(subs.exceso) + " de diferencia.",
        reservaUsd: subs.exceso,
        fuentes: subs.movimientos.map((m) => m.id),
      }
    : aumento
      ? {
          agente: "suscripciones",
          postura: "avisa",
          texto: textoAumento + " Sigue dentro de tu tope, pero conviene mirarlo.",
          reservaUsd: 0,
          fuentes: [aumento.actual.id, aumento.previo.id],
        }
      : {
          agente: "suscripciones",
          postura: "sin_novedad",
          texto: "Llevás " + dinero(subs.monto) + " en suscripciones este mes, sin aumentos.",
          reservaUsd: 0,
          fuentes: subs.movimientos.map((m) => m.id),
        };

  // Analista: cuánto se fue en 30 días y qué pesa más. Solo informa.
  const pagos = datos.movimientos.filter(
    (m) => m.tipo === "pago" && m.direccion === "salida" && m.moneda === "USD" && enVentana(m),
  );
  const gasto = pagos.reduce((s, m) => s + centavos(m.monto), 0) / 100;
  const porCategoria = new Map<string, number>();
  for (const p of pagos) porCategoria.set(p.categoria, (porCategoria.get(p.categoria) ?? 0) + centavos(p.monto));
  const [mayor] = [...porCategoria].sort((a, b) => b[1] - a[1]);
  const proporcion = ingreso.monto > 0 ? Math.round((gasto / ingreso.monto) * 100) : null;
  const analista: Opinion = pagos.length
    ? {
        agente: "analista",
        postura: gasto > ingreso.monto ? "avisa" : "sin_novedad",
        texto:
          "En 30 días gastaste " + dinero(gasto) +
          (proporcion !== null ? " (" + proporcion + "% de este ingreso)" : "") +
          ". Lo que más pesa es " + mayor[0].toLowerCase() + " con " + dinero(mayor[1] / 100) + ".",
        reservaUsd: 0,
        fuentes: [...pagos].sort((a, b) => b.monto - a.monto).slice(0, 3).map((m) => m.id),
      }
    : { agente: "analista", postura: "sin_novedad", texto: "No registraste pagos en USD en los últimos 30 días.", reservaUsd: 0, fuentes: [] };

  const opiniones = [ahorro, seguridad, suscripciones, analista];

  // El orquestador decide: las reservas se descuentan del excedente, nunca lo superan.
  let disponible = centavos(inicial);
  const plan: PasoPlan[] = [];
  for (const opinion of opiniones) {
    if (opinion.reservaUsd <= 0 || disponible <= 0) continue;
    const aparto = Math.min(disponible, centavos(opinion.reservaUsd));
    disponible -= aparto;
    plan.push({
      agente: opinion.agente,
      texto:
        "Aparto " + dinero(aparto / 100) +
        (opinion.agente === "seguridad" ? " hasta que revises el cobro doble." : " por el exceso en suscripciones."),
    });
  }
  if (seguridad.postura === "avisa") plan.push({ agente: "seguridad", texto: "Revisá los comercios nuevos cuando puedas." });
  if (aumento && suscripciones.postura === "avisa") plan.push({ agente: "suscripciones", texto: "Mirá si te sirve " + aumento.actual.destino.slice(0, 40) + " al nuevo precio." });
  const final = disponible / 100;
  plan.push({
    agente: "orquestador",
    texto: base
      ? final > 0
        ? "Te propongo pasar " + dinero(final) + " a USDC. Tus reglas lo revisan y vos confirmás."
        : "Esta vez no convierto nada: todo el excedente queda apartado."
      : "No hay nada para convertir con este ingreso.",
  });

  const reservas = opiniones.filter((o) => o.reservaUsd > 0 && base);
  const veredicto = !base
    ? "El consejo revisó el ingreso: no hay excedente para convertir."
    : reservas.length
      ? "Ahorro quería pasar " + dinero(inicial) + " a USDC. " +
        lista(reservas.map((o) => (o.agente === "seguridad" ? "Seguridad" : "Suscripciones"))) +
        (reservas.length === 1 ? " pidió" : " pidieron") + " apartar plata, así que " +
        (final > 0 ? "el plan es pasar " + dinero(final) + "." : "esta vez no se convierte nada.")
      : "Los cuatro agentes coinciden: pasar " + dinero(inicial) + " a USDC.";

  return { opiniones, plan, veredicto, base, montoInicialUsd: inicial, montoFinalUsd: base ? final : 0 };
}

/** Corre el consejo completo: cálculo, redacción de cada agente en paralelo y la propuesta final. */
export async function convocarConsejo(ingreso: Movimiento, datos: DatosOperativos, sesion: string): Promise<Consejo> {
  const { opiniones, plan, veredicto, base, montoInicialUsd, montoFinalUsd } = deliberar(ingreso, datos);

  const conDetalle: Record<AgenteConsejo, string> = {
    ahorro_inversion: " Ya separé impuestos, gastos fijos y colchón.",
    seguridad: " Mi trabajo es que no se mueva plata con algo raro abierto.",
    suscripciones: " Cuido tu tope de suscripciones.",
    analista: "",
  };
  const [textos, veredictoFinal] = await Promise.all([
    Promise.all(opiniones.map((o) => redactar(o.agente, o.texto, o.texto + conDetalle[o.agente], sesion))),
    redactar("orquestador", veredicto, veredicto + " Nada se mueve sin tu confirmación.", sesion),
  ]);

  const propuesta =
    base && montoFinalUsd > 0
      ? propuestaSchema.parse({
          ...base,
          monto: montoFinalUsd,
          motivo: (veredicto + " Lo decidió el consejo de agentes.").slice(0, 500),
        })
      : undefined;

  return {
    ingresoId: ingreso.id,
    opiniones: opiniones.map((o, i) => ({ ...o, texto: textos[i] })),
    plan,
    veredicto: veredictoFinal,
    montoInicialUsd,
    montoFinalUsd,
    propuesta,
  };
}
