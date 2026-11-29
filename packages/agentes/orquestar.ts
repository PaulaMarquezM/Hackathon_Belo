import { z } from "zod";
import { eventoRequestSchema, propuestaSchema } from "../../apps/web/lib/contrato/schemas";
import type { AlertaSeguridad, Movimiento, Propuesta } from "../../apps/web/lib/contrato/types";
import {
  avisoRepartoIncompleto,
  detectarSuscripciones,
  importe,
  intenciones,
  intencionesDePagos,
  propuestaDeIngreso,
  reconocerPregunta,
  responderPregunta,
  type DatosOperativos,
  type Intencion,
} from "./calculos";
import { generarConIA } from "./ia";
import { filtrosDePregunta, retomaPagos, textoConsulta, type FiltrosPregunta } from "./filtros";

const especialista = {
  gasto_semanal: "analista",
  cantidad_pagos: "analista",
  promedio_pagos: "analista",
  mayor_gasto: "analista",
  menor_gasto: "analista",
  primer_pago: "analista",
  ultimo_pago: "analista",
  comercio_mayor_gasto: "analista",
  ingresos: "analista",
  desconocida: "analista",
  suscripciones: "suscripciones",
  duplicado: "seguridad",
  comercios_nuevos: "seguridad",
  ahorro: "ahorro_inversion",
  recortar: "analista",
} as const satisfies Record<Intencion, string>;
type Especialista = (typeof especialista)[Intencion];

const instrucciones = {
  analista:
    "Explicá el resultado calculado en español rioplatense. Elegí la redacción más clara para la consulta.",
  suscripciones: "Explicá el gasto recurrente. Priorizá el aumento y el tope si figuran en los hechos.",
  seguridad: "Explicá la detección recibida, sin juzgar fraude ni dar por congelada la tarjeta.",
  ahorro_inversion:
    "Explicá el reparto autorizado y su estado. No recomiendes inversiones ni afirmes ejecución.",
};
const clasificacionSchema = z.object({ intencion: z.enum(intenciones) }).strict();

async function explicar(agente: Especialista, directa: string, detalle: string, sesion: string) {
  // Las dos redacciones provienen de hechos calculados. El schema impide añadir importes o acciones.
  const schema = z.object({ agente: z.literal(agente), texto: z.enum([directa, detalle]) }).strict();
  const resultado = await generarConIA({
    uso: agente,
    sesion,
    schema,
    respaldo: { agente, texto: directa },
    sistema: instrucciones[agente],
    contexto: JSON.stringify({ agente, opciones: [directa, detalle] }),
  });
  return resultado.texto;
}

export class ErrorOperativo extends Error {
  constructor(
    readonly estado: number,
    readonly codigo: string,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

function propuestaDeSeguridad(
  alerta: AlertaSeguridad,
  mov: Movimiento,
  motivo: string,
): Propuesta | undefined {
  const previa = alerta.propuesta;
  if (previa) {
    if (
      previa.tipo !== "congelar_tarjeta" ||
      previa.agente !== "seguridad" ||
      (previa.estado !== "borrador" && previa.estado !== "pendiente_evaluacion")
    )
      return;
    return propuestaSchema.parse({ ...previa, motivo });
  }
  if (alerta.tipo !== "duplicado") return;
  return propuestaSchema.parse({
    id: mov.id,
    agente: "seguridad",
    tipo: "congelar_tarjeta",
    destino: "Tarjeta",
    monto: mov.monto,
    moneda: mov.moneda,
    motivo,
    creadaEn: mov.fecha,
    estado: "pendiente_evaluacion",
    metadata: { movimientoOrigenId: mov.id, comercio: mov.destino },
  });
}

interface Resultado {
  agente: Especialista;
  respuesta: string;
  fuentes: string[];
  propuesta?: Propuesta;
  alerta?: AlertaSeguridad;
}

type Entrada = { evento?: { tipo: string; movimientoId: string }; mensaje?: string; preguntasAnteriores?: string[] };

const consultasSobrePagos = new Set<Intencion>(intencionesDePagos);
const resumenesDelConjunto = new Set<Intencion>(["gasto_semanal", "cantidad_pagos", "promedio_pagos"]);

function filtrosDelTurno(
  mensaje: string,
  intencion: Intencion,
  anteriores: string[],
  datos: DatosOperativos,
): FiltrosPregunta {
  const leer = (pregunta: string) => filtrosDePregunta(pregunta, datos.al, datos.movimientos, datos.historialDesde);
  const filtros = leer(mensaje);
  if (filtros.aviso || !consultasSobrePagos.has(intencion) || !retomaPagos(textoConsulta(mensaje))) return filtros;

  // Reconstruimos el alcance con las preguntas. Los importes y los movimientos siempre salen del historial actual.
  for (const pregunta of [...anteriores].reverse()) {
    if (!resumenesDelConjunto.has(reconocerPregunta(pregunta))) break;
    const previos = leer(pregunta);
    if (previos.aviso) break;
    if (!filtros.moneda || !previos.moneda || filtros.moneda === previos.moneda) filtros.umbral ??= previos.umbral;
    filtros.moneda ??= previos.moneda;
    filtros.periodo ??= previos.periodo;
    filtros.comercio ??= previos.comercio;
    filtros.suscripciones ??= previos.suscripciones;
    if (!retomaPagos(textoConsulta(pregunta))) return filtros;
  }
  return { aviso: "¿A qué pagos te referís? Indicame el período o el comercio que querés revisar." };
}

export async function orquestar(
  entrada: Entrada,
  datos: DatosOperativos,
  sesion: string,
): Promise<Resultado> {
  if (Number(entrada.evento !== undefined) + Number(entrada.mensaje !== undefined) !== 1) {
    throw new ErrorOperativo(400, "ENTRADA_INVALIDA", "Enviá un evento o un mensaje.");
  }
  if (datos.problemaHistorial) {
    const { estado, codigo, mensaje } = datos.problemaHistorial;
    if (entrada.mensaje !== undefined) return { agente: "analista", respuesta: mensaje, fuentes: [] };
    throw new ErrorOperativo(estado, codigo, mensaje);
  }
  if (entrada.mensaje !== undefined) {
    const conocida = reconocerPregunta(entrada.mensaje);
    const filtros = filtrosDelTurno(entrada.mensaje, conocida, entrada.preguntasAnteriores ?? [], datos);
    if (filtros.aviso) return { agente: "analista", respuesta: filtros.aviso, fuentes: [] };
    const intencion =
      conocida !== "desconocida"
        ? conocida
        : (
            await generarConIA({
              uso: "orquestador",
              sesion,
              schema: clasificacionSchema,
              respaldo: { intencion: "desconocida" },
              sistema:
                "Clasificá únicamente el tema de esta consulta. Si no coincide con las opciones, elegí desconocida.",
              contexto: entrada.mensaje,
            })
          ).intencion;
    const agente = especialista[intencion];
    const hecho = responderPregunta(intencion, datos, filtros.moneda, filtros);
    if (!hecho.fuentes.length) return { agente, ...hecho };
    const detalle = hecho.respuesta + " Podés revisar los movimientos de respaldo.";
    const respuesta = await explicar(
      agente,
      hecho.respuesta,
      detalle.length <= 500 ? detalle : hecho.respuesta,
      sesion,
    );
    return { agente, respuesta, fuentes: hecho.fuentes };
  }

  const evento = eventoRequestSchema.safeParse(entrada.evento);
  if (!evento.success)
    throw new ErrorOperativo(400, "EVENTO_INVALIDO", "Revisá el tipo y el identificador del evento.");
  const mov = datos.movimientos.find(
    (m) => m.id === evento.data.movimientoId && Date.parse(m.fecha) <= Date.parse(datos.al),
  );
  if (!mov)
    throw new ErrorOperativo(404, "MOVIMIENTO_NO_ENCONTRADO", "El movimiento no aparece en el historial.");
  const ingreso = evento.data.tipo === "ingreso";
  if (
    ingreso
      ? mov.tipo !== "ingreso" || mov.direccion !== "entrada"
      : mov.tipo !== "pago" || mov.direccion !== "salida"
  ) {
    throw new ErrorOperativo(422, "EVENTO_INCOMPATIBLE", "El tipo de evento no coincide con el movimiento.");
  }
  const fuentes = [mov.id];
  if (ingreso) {
    const aviso = avisoRepartoIncompleto(datos);
    if (aviso) return { agente: "ahorro_inversion", respuesta: aviso, fuentes };
    const propuesta = propuestaDeIngreso(mov, datos);
    if (!propuesta)
      return {
        agente: "ahorro_inversion",
        respuesta: "Este ingreso no tiene excedente disponible para una conversión autorizada.",
        fuentes,
      };
    const respuesta = await explicar(
      "ahorro_inversion",
      propuesta.motivo,
      propuesta.motivo + " La conversión requiere evaluación.",
      sesion,
    );
    return { agente: "ahorro_inversion", propuesta: { ...propuesta, motivo: respuesta }, respuesta, fuentes };
  }

  const detecciones = datos.alertas.filter((a) => a.movimientoId === mov.id);
  const alerta = detecciones.find((a) => a.tipo === "duplicado") ?? detecciones[0];
  if (alerta) {
    const detalle = alerta.explicacion + " Revisá este cobro.";
    const respuesta = await explicar(
      "seguridad",
      alerta.explicacion,
      detalle.length <= 500 ? detalle : alerta.explicacion,
      sesion,
    );
    const propuesta = propuestaDeSeguridad(alerta, mov, respuesta);
    return {
      agente: "seguridad",
      respuesta,
      fuentes,
      propuesta,
      alerta: { tipo: alerta.tipo, movimientoId: mov.id, explicacion: respuesta, propuesta },
    };
  }

  const suscripciones = detectarSuscripciones({ ...datos, al: mov.fecha }, mov.moneda);
  if (suscripciones.movimientos.some((m) => m.id === mov.id)) {
    const aumento = suscripciones.aumentos.find((a) => a.actual.id === mov.id);
    const cambio = aumento ? mov.destino + " subió " + aumento.porcentaje + "%. " : "";
    const gasto =
      cambio + "Llevás " + importe(suscripciones.monto, mov.moneda) + " en suscripciones este mes.";
    const tope =
      suscripciones.tope === null ? "" : " Tu tope es " + importe(suscripciones.tope, mov.moneda) + ".";
    const respuesta = await explicar(
      "suscripciones",
      gasto + tope,
      "Cobro recurrente. " + gasto + tope,
      sesion,
    );
    return { agente: "suscripciones", respuesta, fuentes: aumento ? [mov.id, aumento.previo.id] : fuentes };
  }
  return {
    agente: "analista",
    respuesta: "Registraste un pago de " + importe(mov.monto, mov.moneda) + " en " + mov.destino + ".",
    fuentes,
  };
}
