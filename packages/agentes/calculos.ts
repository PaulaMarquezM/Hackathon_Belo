import type {
  AlertaSeguridad,
  Moneda,
  Movimiento,
  Propuesta,
  Regla,
  Saldo,
  TasaRendimiento,
} from "../../apps/web/lib/contrato/types";
import { propuestaSchema } from "../../apps/web/lib/contrato/schemas";

export interface DatosOperativos {
  al: string;
  movimientos: Movimiento[];
  saldos: Saldo[];
  reglas: Regla[];
  alertas: AlertaSeguridad[];
  tasas: TasaRendimiento[];
  presupuesto: { porcentajeImpuestos: number; gastosFijosUsd: number };
  precioUsdc: { compraUsd: number; referenciaUsd: number } | null;
}

const numero = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
export const importe = (valor: number, moneda: Moneda = "USD") => moneda + " " + numero.format(valor);
const centavos = (valor: number) => Math.round((valor + Number.EPSILON) * 100);
const redondear = (valor: number) => centavos(valor) / 100;
const total = (movimientos: Movimiento[]) => movimientos.reduce((s, m) => s + centavos(m.monto), 0) / 100;

function totalesPorMoneda(movimientos: Movimiento[]) {
  const porMoneda = new Map<Moneda, number>();
  for (const m of movimientos) {
    porMoneda.set(m.moneda, (porMoneda.get(m.moneda) ?? 0) + centavos(m.monto));
  }
  return new Intl.ListFormat("es-AR").format(
    [...porMoneda].map(([moneda, suma]) => importe(suma / 100, moneda)),
  );
}

function pagosAlCorte(datos: DatosOperativos, moneda?: Moneda) {
  const hasta = Date.parse(datos.al);
  return datos.movimientos.filter(
    (m) =>
      m.tipo === "pago" &&
      m.direccion === "salida" &&
      (!moneda || m.moneda === moneda) &&
      Date.parse(m.fecha) <= hasta,
  );
}

/** Últimos siete días calendario en UTC, incluido el día de corte del historial. */
export function pagosSemanales(datos: DatosOperativos, moneda?: Moneda) {
  const inicio = new Date(datos.al);
  inicio.setUTCHours(0, 0, 0, 0);
  inicio.setUTCDate(inicio.getUTCDate() - 6);
  return pagosAlCorte(datos, moneda).filter((m) => Date.parse(m.fecha) >= inicio.getTime());
}

export function detectarSuscripciones(datos: DatosOperativos, moneda: Moneda = "USD") {
  const mes = new Date(datos.al);
  mes.setUTCDate(1);
  mes.setUTCHours(0, 0, 0, 0);
  const inicio = mes.getTime();
  mes.setUTCMonth(mes.getUTCMonth() - 1);
  const inicioAnterior = mes.getTime();
  const recurrentes = pagosAlCorte(datos, moneda)
    .filter((m) => m.esSuscripcion ?? /^suscripci[oó]n(es)?$/i.test(m.categoria))
    .sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha));
  const actuales = recurrentes.filter((m) => Date.parse(m.fecha) >= inicio);
  const anteriores = new Map(
    recurrentes
      .filter((m) => {
        const fecha = Date.parse(m.fecha);
        return fecha >= inicioAnterior && fecha < inicio;
      })
      .map((m) => [m.comercioNormalizado, m]),
  );
  const ultimos = new Map(actuales.map((m) => [m.comercioNormalizado, m]));
  const aumentos = [...ultimos.values()].flatMap((actual) => {
    const previo = anteriores.get(actual.comercioNormalizado);
    if (!previo || actual.monto <= previo.monto) return [];
    return [{ actual, previo, porcentaje: redondear((actual.monto / previo.monto - 1) * 100) }];
  });
  const limites = datos.reglas.flatMap((r) =>
    r.activa && r.tipo === "tope_suscripciones_mes" && r.parametros.moneda === moneda
      ? [r.parametros.monto]
      : [],
  );
  const tope = limites.length ? Math.min(...limites) : null;
  const monto = total(actuales);
  return {
    monto,
    tope,
    exceso: tope === null ? null : Math.max(0, redondear(monto - tope)),
    aumentos,
    movimientos: actuales,
  };
}

export function calcularResumen(datos: DatosOperativos) {
  return {
    saldos: datos.saldos,
    gastoSemanal: total(pagosSemanales(datos, "USD")),
    suscripciones: detectarSuscripciones(datos).monto,
    alertas: datos.alertas,
  };
}

export function calcularRepartoIngreso(ingreso: Movimiento, datos: DatosOperativos) {
  if (ingreso.tipo !== "ingreso" || ingreso.direccion !== "entrada" || ingreso.moneda !== "USD") return null;
  const saldoUsd = datos.saldos.find((s) => s.moneda === "USD");
  if (!saldoUsd) return null;
  const monto = centavos(ingreso.monto);
  const saldo = Math.max(0, centavos(saldoUsd.disponible));
  const disponible = Math.min(monto, saldo);
  const impuestos = Math.min(
    disponible,
    Math.max(0, Math.round((monto * datos.presupuesto.porcentajeImpuestos) / 100)),
  );
  const gastosFijos = Math.min(
    disponible - impuestos,
    Math.max(0, centavos(datos.presupuesto.gastosFijosUsd)),
  );
  const objetivos = datos.reglas.flatMap((r) =>
    r.activa && r.tipo === "saldo_minimo" && r.parametros.moneda === "USD" ? [r.parametros.monto] : [],
  );
  const objetivo = Math.max(0, ...objetivos);
  const restante = disponible - impuestos - gastosFijos;
  // El saldo de la foto ya incluye el ingreso. El dinero previo también puede cubrir el colchón.
  const colchon = Math.min(restante, Math.max(0, centavos(objetivo) - Math.max(0, saldo - monto)));
  const excedente = restante - colchon;
  const autorizada = datos.reglas.some(
    (r) => r.activa && r.tipo === "inversion_autorizada" && r.parametros.productos.includes("USDC"),
  );
  const tasa = datos.tasas.find((t) => t.moneda === "USDC");
  const precio = datos.precioUsdc;
  const cantidadUsdc =
    precio && precio.compraUsd > 0 && precio.referenciaUsd > 0 ? excedente / 100 / precio.compraUsd : null;
  const costoUsd =
    cantidadUsdc !== null && precio ? redondear(excedente / 100 - cantidadUsdc * precio.referenciaUsd) : null;
  const spreadPorcentaje =
    cantidadUsdc !== null && precio ? redondear((precio.compraUsd / precio.referenciaUsd - 1) * 100) : null;
  const rendimientoUsdc =
    cantidadUsdc !== null && tasa ? redondear((cantidadUsdc * tasa.tasaAnualReferencia) / 100) : null;
  return {
    impuestos: impuestos / 100,
    gastosFijos: gastosFijos / 100,
    colchon: colchon / 100,
    yaUtilizado: (monto - disponible) / 100,
    excedente: excedente / 100,
    objetivo,
    autorizada,
    tasa,
    precio,
    costoUsd,
    spreadPorcentaje,
    rendimientoUsdc,
  };
}

export function propuestaDeIngreso(ingreso: Movimiento, datos: DatosOperativos): Propuesta | undefined {
  const reparto = calcularRepartoIngreso(ingreso, datos);
  if (!reparto?.autorizada || reparto.excedente <= 0) return;
  return propuestaSchema.parse({
    id: ingreso.id.length < 128 ? ingreso.id.replace(/^mov-/, "prop-") : ingreso.id,
    tipo: "conversion",
    destino: "USDC",
    monto: reparto.excedente,
    moneda: ingreso.moneda,
    agente: "ahorro_inversion",
    creadaEn: ingreso.fecha,
    estado: "pendiente_evaluacion",
    motivo:
      "Quedan " +
      importe(reparto.excedente) +
      " después de reservar impuestos, gastos fijos y colchón. Autorizaste USDC.",
    metadata: {
      monedaDestino: "USDC",
      tasaReferenciaAnual:
        reparto.tasa && reparto.tasa.tasaAnualReferencia >= 0 ? reparto.tasa.tasaAnualReferencia : undefined,
      porcentajeImpuestos: datos.presupuesto.porcentajeImpuestos,
      gastoFijo: reparto.gastosFijos,
      colchonObjetivo: reparto.objetivo,
      movimientoOrigenId: ingreso.id,
    },
  });
}

export const intenciones = [
  "gasto_semanal",
  "suscripciones",
  "mayor_gasto",
  "ingresos",
  "comercios_nuevos",
  "duplicado",
  "ahorro",
  "desconocida",
] as const;
export type Intencion = (typeof intenciones)[number];

export function reconocerPregunta(mensaje: string): Intencion {
  const texto = mensaje
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (/duplicad|dos veces|doble cobro/.test(texto)) return "duplicado";
  if (/comercio|negocio|destinatario/.test(texto) && /nuev|primer/.test(texto)) return "comercios_nuevos";
  if (/suscrip|netflix|spotify|recurrent/.test(texto)) return "suscripciones";
  if (/mayor|mas (caro|alto|grande)|gaste mas/.test(texto)) return "mayor_gasto";
  if (/repart|ahorr|invert|colchon|excedente/.test(texto)) return "ahorro";
  if (/recibi|ingres|entro|cobre/.test(texto)) return "ingresos";
  if (/gast|pague|pagos/.test(texto) && /semana|siete dias|7 dias/.test(texto)) return "gasto_semanal";
  if (/usdc/.test(texto)) return "ahorro";
  return "desconocida";
}

export function ultimoIngreso(datos: DatosOperativos) {
  return datos.movimientos
    .filter(
      (m) =>
        m.tipo === "ingreso" &&
        m.moneda === "USD" &&
        m.direccion === "entrada" &&
        Date.parse(m.fecha) <= Date.parse(datos.al),
    )
    .sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha))[0];
}

export function responderPregunta(
  intencion: Intencion,
  datos: DatosOperativos,
  moneda?: Moneda,
): { respuesta: string; fuentes: string[] } {
  const semana = pagosSemanales(datos, moneda);
  switch (intencion) {
    case "gasto_semanal":
      return {
        respuesta: semana.length
          ? "Gastaste " + totalesPorMoneda(semana) + " en pagos en los últimos 7 días."
          : "No registraste pagos en los últimos 7 días.",
        fuentes: semana.map((m) => m.id),
      };
    case "mayor_gasto": {
      const mayores = new Map<Moneda, Movimiento>();
      for (const pago of semana) {
        if (pago.monto > (mayores.get(pago.moneda)?.monto ?? 0)) mayores.set(pago.moneda, pago);
      }
      const pagos = [...mayores.values()];
      const detalle = pagos.map((m) => importe(m.monto, m.moneda) + " en " + m.destino.slice(0, 80));
      return {
        respuesta: pagos.length
          ? "Mayor pago por moneda en los últimos 7 días · " + detalle.join(" y ") + "."
          : "No registraste pagos en los últimos 7 días.",
        fuentes: pagos.map((m) => m.id),
      };
    }
    case "suscripciones": {
      const s = detectarSuscripciones(datos, moneda);
      const limite = s.tope === null ? "" : " Tu tope es " + importe(s.tope, moneda) + ".";
      const aumento = s.aumentos[0];
      const detalle = aumento
        ? " " +
          aumento.actual.destino +
          " subió " +
          numero.format(aumento.porcentaje) +
          "% frente al mes anterior."
        : "";
      return {
        respuesta: "Este mes llevás " + importe(s.monto, moneda) + " en suscripciones." + limite + detalle,
        fuentes: [...s.movimientos.map((m) => m.id), ...(aumento ? [aumento.previo.id] : [])],
      };
    }
    case "ingresos": {
      const mes = new Date(datos.al).toISOString().slice(0, 7);
      const ingresos = datos.movimientos.filter(
        (m) =>
          m.tipo === "ingreso" &&
          (!moneda || m.moneda === moneda) &&
          m.direccion === "entrada" &&
          Date.parse(m.fecha) <= Date.parse(datos.al) &&
          new Date(m.fecha).toISOString().startsWith(mes),
      );
      return {
        respuesta: ingresos.length
          ? "Recibiste " + totalesPorMoneda(ingresos) + " en ingresos este mes."
          : "No registraste ingresos este mes.",
        fuentes: ingresos.map((m) => m.id),
      };
    }
    case "comercios_nuevos":
    case "duplicado": {
      const tipo = intencion === "duplicado" ? "duplicado" : "comercio_nuevo";
      const alertas = datos.alertas.filter((a) => a.tipo === tipo);
      const fuentes = alertas.map((a) => a.movimientoId);
      if (tipo === "duplicado")
        return {
          respuesta: alertas[0]?.explicacion ?? "No hay cobros marcados como duplicados.",
          fuentes: fuentes.slice(0, 1),
        };
      const comercios = [
        ...new Set(datos.movimientos.filter((m) => fuentes.includes(m.id)).map((m) => m.destino)),
      ];
      const muestra = comercios.slice(0, 2).join(" y ");
      return {
        respuesta: comercios.length
          ? "Comercios nuevos detectados (" + comercios.length + ") · " + muestra + "."
          : "No hay comercios nuevos detectados.",
        fuentes,
      };
    }
    case "ahorro": {
      const ingreso = ultimoIngreso(datos);
      const propuesta = ingreso && propuestaDeIngreso(ingreso, datos);
      return {
        respuesta: propuesta?.motivo ?? "No hay excedente disponible para una conversión autorizada a USDC.",
        fuentes: ingreso ? [ingreso.id] : [],
      };
    }
    default:
      return {
        respuesta:
          "Podés preguntarme por los pagos de la semana, tus suscripciones, el mayor gasto, los ingresos o los comercios nuevos.",
        fuentes: [],
      };
  }
}
