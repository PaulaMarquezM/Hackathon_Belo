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
import { normalizarComercio } from "@belo/motor";
import { comparadores, retomaPagos, seleccionDeSuscripciones, textoConsulta, type FiltrosPregunta } from "./filtros";

export interface ProblemaHistorial {
  estado: 401 | 403 | 503;
  codigo: string;
  mensaje: string;
}

export interface DatosOperativos {
  historialDesde?: string;
  problemaHistorial?: ProblemaHistorial;
  saldosNoDisponibles?: boolean;
  al: string;
  movimientos: Movimiento[];
  saldos: Saldo[];
  reglas: Regla[];
  alertas: AlertaSeguridad[];
  tasas: TasaRendimiento[];
  presupuesto: { porcentajeImpuestos: number; gastosFijosUsd: number } | null;
  precioUsdc: { compraUsd: number; referenciaUsd: number } | null;
}

const numero = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
const diaMes = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long", timeZone: "UTC" });
const enumerar = new Intl.ListFormat("es-AR");
export const importe = (valor: number, moneda: Moneda = "USD") => moneda + " " + numero.format(valor);
const centavos = (valor: number) => Math.round((valor + Number.EPSILON) * 100);
const redondear = (valor: number) => centavos(valor) / 100;
const total = (movimientos: Movimiento[]) => movimientos.reduce((s, m) => s + centavos(m.monto), 0) / 100;

function agruparMovimientos<K>(movimientos: Movimiento[], claveDe: (m: Movimiento) => K) {
  const grupos = new Map<K, Movimiento[]>();
  for (const m of movimientos) {
    const clave = claveDe(m);
    const grupo = grupos.get(clave);
    if (grupo) grupo.push(m);
    else grupos.set(clave, [m]);
  }
  return grupos;
}

function totalesPorMoneda(movimientos: Movimiento[]) {
  return enumerar.format(
    [...agruparMovimientos(movimientos, m => m.moneda)].map(([moneda, grupo]) => importe(total(grupo), moneda)),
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

const esSuscripcion = (m: Movimiento) => m.esSuscripcion ?? /^suscripci[oó]n(es)?$/i.test(m.categoria);

export function detectarSuscripciones(datos: DatosOperativos, moneda: Moneda = "USD") {
  const mes = new Date(datos.al);
  mes.setUTCDate(1);
  mes.setUTCHours(0, 0, 0, 0);
  const inicio = mes.getTime();
  mes.setUTCMonth(mes.getUTCMonth() - 1);
  const inicioAnterior = mes.getTime();
  const recurrentes = pagosAlCorte(datos, moneda)
    .filter(esSuscripcion)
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

export function avisoRepartoIncompleto(datos: DatosOperativos) {
  if (!datos.presupuesto || datos.saldosNoDisponibles) {
    return "Para calcular el reparto necesito el saldo y un presupuesto de impuestos y gastos fijos.";
  }
}

export function calcularRepartoIngreso(ingreso: Movimiento, datos: DatosOperativos) {
  if (ingreso.tipo !== "ingreso" || ingreso.direccion !== "entrada" || ingreso.moneda !== "USD") return null;
  const saldoUsd = datos.saldos.find((s) => s.moneda === "USD");
  if (!saldoUsd || !datos.presupuesto) return null;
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
  if (!reparto?.autorizada || reparto.excedente <= 0 || !datos.presupuesto) return;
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

export const intencionesDePagos = [
  "gasto_semanal",
  "cantidad_pagos",
  "promedio_pagos",
  "mayor_gasto",
  "menor_gasto",
  "primer_pago",
  "ultimo_pago",
  "comercio_mayor_gasto",
] as const;

export const intenciones = [
  ...intencionesDePagos,
  "suscripciones",
  "ingresos",
  "comercios_nuevos",
  "duplicado",
  "ahorro",
  "recortar",
  "desconocida",
] as const;
export type Intencion = (typeof intenciones)[number];

export function reconocerPregunta(mensaje: string): Intencion {
  const texto = textoConsulta(mensaje);
  if (/duplicad|dos veces|doble cobro/.test(texto)) return "duplicado";
  const pagos = /\b(?:pagos?|pague|gaste|gastos?|compras?|cargos?|cobros?|suscripcion(?:es)?)\b/.test(texto);
  const seguimiento = retomaPagos(texto);
  if ((pagos || seguimiento) && !/\b(?:recibi|ingresos?|cobre)\b/.test(texto)) {
    if (/\b(?:promedio|la media|(?:importe|gasto|pago) medio)\b/.test(texto)) return "promedio_pagos";
    const pideCantidad = /\b(?:cuant[oa]s|(?:cantidad|numero|conteo) de) (?:pagos|gastos|compras|cargos|cobros|suscripciones|veces)\b/.test(texto);
    if (pideCantidad || /\bcuant[oa]s (?:super|pasaron|exced|fueron|quedaron|costaron)/.test(texto)
        || (seguimiento && /\bcuant[oa]s\b/.test(texto))) return "cantidad_pagos";
    if (/\b(?:primer[ao]? (?:pago|gasto|compra|cargo|cobro)|mas antigu[oa])\b/.test(texto)) return "primer_pago";
    if (/\b(?:ultim[oa] (?:pago|gasto|compra|cargo|cobro)|mas reciente)\b/.test(texto)) return "ultimo_pago";
    if (/\b(?:menor (?:pago|gasto|importe)|mas (?:chic[oa]|pequen[oa]|barat[oa]|baj[oa])|(?:importe|pago|gasto) minimo)\b/.test(texto)) return "menor_gasto";
  }
  const comercio = /\b(?:comercio|negocio|tienda|proveedor|destinatario)s?\b/.test(texto);
  if (comercio && /\b(?:mas|mayor)\b/.test(texto)
      && /\b(?:sumando|acumul\w*|en total|se llevo mas dinero|gaste mas)\b/.test(texto)) return "comercio_mayor_gasto";
  if (comercio && /nuev|primer/.test(texto)) return "comercios_nuevos";
  if (/\bmayor\b(?! (?:a|que)\b)|mas (caro|alto|grande)|gaste mas(?! de\b)/.test(texto)) return "mayor_gasto";
  // "¿En qué debería ahorrar o invertir?" pide el reparto del ingreso, salvo que también hable de gastar menos.
  const recortar = /dejar de gastar|gastar menos|pagar menos|gasto de mas|recort|reduc|achic/.test(texto);
  if (!recortar && /invert|inversi|usdc|colchon|excedente/.test(texto)) return "ahorro";
  // "¿En qué debería ahorrar / dejar de gastar?" pide dónde recortar, no el reparto del ingreso.
  if (recortar || /en que (?:deberia |puedo |podria )?ahorr|donde (?:deberia |puedo |podria )?ahorr|ahorrar en/.test(texto)) return "recortar";
  if (/repart|ahorr|invert|colchon|excedente/.test(texto)) return "ahorro";
  if (/recibi|ingres|entro|cobre/.test(texto)) return "ingresos";
  const suscripciones = seleccionDeSuscripciones(texto);
  if (suscripciones === "excluir" || suscripciones === "todas") return "gasto_semanal";
  if (/suscrip|netflix|spotify|recurrent/.test(texto)) return "suscripciones";
  if ((pagos || seguimiento) && /\b(?:total|sumaron|suman)\b/.test(texto)) return "gasto_semanal";
  if (/\b(?:gaste|pague)\b|cuanto gast/.test(texto) || (/gast|pagos/.test(texto) && /semana|siete dias|7 dias/.test(texto))) return "gasto_semanal";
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

function mayorGastoPorComercio(pagos: Movimiento[], cuando: string) {
  const detalle: string[] = [];
  const fuentes: string[] = [];
  for (const [moneda, grupo] of agruparMovimientos(pagos, m => m.moneda)) {
    const comercios = agruparMovimientos(grupo, m => normalizarComercio(m.destino));
    const ranking = [...comercios.values()]
      .map(movs => ({ movs, suma: total(movs) }))
      .sort((a, b) => b.suma - a.suma);
    const primero = ranking[0];
    const lideres = ranking.filter(c => c.suma === primero.suma);
    const nombre = primero.movs[0].destino.slice(0, 65);
    if (lideres.length === 1) {
      detalle.push(nombre + " con " + importe(primero.suma, moneda) + " en " + primero.movs.length + (primero.movs.length === 1 ? " pago" : " pagos"));
    } else {
      detalle.push(nombre + " y " + (lideres.length - 1) + " más, con " + importe(primero.suma, moneda) + " cada uno");
    }
    for (const lider of lideres) {
      for (const m of lider.movs) fuentes.push(m.id);
    }
  }
  return { respuesta: "El mayor gasto acumulado " + cuando + " fue en " + enumerar.format(detalle) + ".", fuentes };
}

export function responderPregunta(
  intencion: Intencion,
  origen: DatosOperativos,
  moneda?: Moneda,
  filtros: FiltrosPregunta = {},
): { respuesta: string; fuentes: string[] } {
  const { comercio, periodo } = filtros;
  const datos = {
    ...origen,
    al: periodo ? new Date(periodo.hasta).toISOString() : origen.al,
    movimientos: comercio
      ? origen.movimientos.filter(m => normalizarComercio(m.destino) === comercio.clave)
      : origen.movimientos,
  };
  const donde = comercio ? " en " + comercio.nombre : "";
  const cuando = periodo?.etiqueta ?? "en los últimos 7 días";
  const pagosDelPeriodo = periodo
    ? pagosAlCorte(datos, moneda).filter(m => Date.parse(m.fecha) >= periodo.desde)
    : pagosSemanales(datos, moneda);
  const { suscripciones, umbral } = filtros;
  if (umbral && !moneda) return { respuesta: "¿En qué moneda querés comparar los importes (USD, ARS o USDC)?", fuentes: [] };
  const pagos = pagosDelPeriodo.filter(m => {
    if (suscripciones === "excluir" && esSuscripcion(m)) return false;
    if (suscripciones === "solo" && !esSuscripcion(m)) return false;
    return !umbral || comparadores[umbral.operador].acepta(centavos(m.monto), centavos(umbral.monto));
  });
  const categoria = suscripciones === "excluir" ? ", sin contar suscripciones"
    : suscripciones === "solo" ? ", solo suscripciones" : "";
  const porImporte = umbral ? " " + comparadores[umbral.operador].texto + " " + importe(umbral.monto, moneda) : "";
  const enMoneda = moneda && !umbral ? " en " + moneda : "";
  const alcance = porImporte + enMoneda + donde + " " + cuando + categoria;
  const sinPagos = { respuesta: "No registraste pagos" + alcance + ".", fuentes: [] };
  switch (intencion) {
    case "cantidad_pagos":
      return {
        respuesta: "Hiciste " + pagos.length + (pagos.length === 1 ? " pago" : " pagos") + alcance + ".",
        fuentes: pagos.map(m => m.id),
      };
    case "promedio_pagos": {
      if (!pagos.length) return { respuesta: "No hay pagos para calcular el promedio" + alcance + ".", fuentes: [] };
      const promedios = [...agruparMovimientos(pagos, m => m.moneda)].map(([divisa, grupo]) => {
        const suma = total(grupo);
        const media = importe(Math.round(centavos(suma) / grupo.length) / 100, divisa);
        return media + " (" + importe(suma, divisa) + " en " + grupo.length + (grupo.length === 1 ? " pago)" : " pagos)");
      });
      return {
        respuesta: "El promedio fue de " + enumerar.format(promedios) + (umbral ? " para los pagos" + porImporte : "") + donde + " " + cuando + categoria + ".",
        fuentes: pagos.map(m => m.id),
      };
    }
    case "gasto_semanal":
      return pagos.length ? {
        respuesta: "Gastaste " + totalesPorMoneda(pagos) + " en pagos" + porImporte + donde + " " + cuando + categoria + ".",
        fuentes: pagos.map((m) => m.id),
      } : sinPagos;
    case "primer_pago":
    case "ultimo_pago": {
      if (!pagos.length) return sinPagos;
      const primero = intencion === "primer_pago";
      const elegido = pagos.reduce((vigente, m) => {
        const diferencia = Date.parse(m.fecha) - Date.parse(vigente.fecha);
        return (primero ? diferencia < 0 : diferencia > 0) ? m : vigente;
      });
      return {
        respuesta: "Tu " + (primero ? "primer" : "último") + " pago" + porImporte + " en " + elegido.destino.slice(0, 80)
          + " " + cuando + " fue de " + importe(elegido.monto, elegido.moneda) + " el " + diaMes.format(new Date(elegido.fecha)) + ".",
        fuentes: [elegido.id],
      };
    }
    case "comercio_mayor_gasto":
      return pagos.length ? mayorGastoPorComercio(pagos, cuando) : sinPagos;
    case "menor_gasto":
    case "mayor_gasto": {
      if (!pagos.length) return sinPagos;
      const menor = intencion === "menor_gasto";
      const porMoneda = new Map<Moneda, Movimiento>();
      for (const pago of pagos) {
        const previo = porMoneda.get(pago.moneda);
        if (!previo || (menor ? pago.monto < previo.monto : pago.monto > previo.monto)) porMoneda.set(pago.moneda, pago);
      }
      const extremos = [...porMoneda.values()];
      const detalle = extremos.map(m => importe(m.monto, m.moneda) + " en " + m.destino.slice(0, 65) + " el " + diaMes.format(new Date(m.fecha)));
      return {
        respuesta: (menor ? "Menor" : "Mayor") + " pago por moneda " + cuando + " · " + enumerar.format(detalle) + ".",
        fuentes: extremos.map(m => m.id),
      };
    }
    case "suscripciones": {
      if (periodo && !periodo.mes) {
        const enMoneda = pagos.filter(m => esSuscripcion(m) && m.moneda === (moneda ?? "USD"));
        return { respuesta: "Pagaste " + importe(total(enMoneda), moneda) + " en suscripciones" + donde + " " + cuando + ".", fuentes: enMoneda.map(m => m.id) };
      }
      const s = detectarSuscripciones(datos, moneda);
      const limite = s.tope === null || comercio || periodo ? "" : " Tu tope es " + importe(s.tope, moneda) + ".";
      const aumento = comercio ? undefined : s.aumentos[0];
      const detalle = aumento
        ? " " +
          aumento.actual.destino +
          " subió " +
          numero.format(aumento.porcentaje) +
          "% frente al mes anterior."
        : "";
      return {
        respuesta: (periodo || comercio
          ? "Pagaste " + importe(s.monto, moneda) + (comercio ? " a " + comercio.nombre : " en suscripciones") + " " + (periodo?.etiqueta ?? "este mes")
          : "Este mes llevás " + importe(s.monto, moneda) + " en suscripciones") + "." + limite + detalle,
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
          (periodo ? Date.parse(m.fecha) >= periodo.desde : new Date(m.fecha).toISOString().startsWith(mes)),
      );
      const alcance = (comercio ? " de " + comercio.nombre : "") + " " + (periodo?.etiqueta ?? "este mes");
      return {
        respuesta: ingresos.length
          ? "Recibiste " + totalesPorMoneda(ingresos) + alcance + "."
          : "No registraste ingresos" + alcance + ".",
        fuentes: ingresos.map((m) => m.id),
      };
    }
    case "comercios_nuevos":
    case "duplicado": {
      const tipo = intencion === "duplicado" ? "duplicado" : "comercio_nuevo";
      const ids = new Set(datos.movimientos.filter(m => (!moneda || m.moneda === moneda)
        && (!periodo || (Date.parse(m.fecha) >= periodo.desde && Date.parse(m.fecha) <= periodo.hasta))).map(m => m.id));
      const alertas = datos.alertas.filter(a => a.tipo === tipo && ids.has(a.movimientoId));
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
      if (periodo || comercio || moneda === "ARS") {
        return { respuesta: "El reparto disponible corresponde al último ingreso en USD. Podés consultarlo sin filtros.", fuentes: [] };
      }
      const aviso = avisoRepartoIncompleto(datos);
      if (aviso) return { respuesta: aviso, fuentes: [] };
      const ingreso = ultimoIngreso(datos);
      const reparto = ingreso && calcularRepartoIngreso(ingreso, datos);
      if (!ingreso || !reparto) return { respuesta: "Todavía no tengo un ingreso en USD para calcular cuánto podés ahorrar.", fuentes: [] };
      const separado = [
        reparto.impuestos > 0 ? importe(reparto.impuestos) + " para impuestos" : "",
        reparto.gastosFijos > 0 ? importe(reparto.gastosFijos) + " para gastos fijos" : "",
        reparto.colchon > 0 ? importe(reparto.colchon) + " para tu colchón" : "",
      ].filter(Boolean);
      const base = "De tu último ingreso de " + importe(ingreso.monto) +
        (separado.length ? " separé " + new Intl.ListFormat("es-AR").format(separado) + "." : ".");
      const destino = reparto.excedente <= 0
        ? " No queda excedente para ahorrar esta vez."
        : reparto.autorizada
          ? " Quedan " + importe(reparto.excedente) + " libres y autorizaste USDC" +
            (reparto.tasa ? " (referencia " + numero.format(reparto.tasa.tasaAnualReferencia) + "% al año, variable)" : "") +
            ". Tocá «Ver la propuesta» en Inicio y tus agentes te dicen cuánto conviene pasar."
          : " Quedan " + importe(reparto.excedente) + " libres. Para que te proponga pasarlos a USDC, autorizalo en Configuración.";
      return {
        respuesta: (base + destino + " No es una recomendación de inversión personalizada.").slice(0, 480),
        fuentes: [ingreso.id],
      };
    }
    case "recortar":
      return dondeRecortar(datos, moneda ?? "USD");
    default:
      return {
        respuesta:
          "Podés preguntarme por los pagos de la semana, tus suscripciones, el mayor gasto, los ingresos, los comercios nuevos o dónde gastar menos.",
        fuentes: [],
      };
  }
}

/**
 * Dónde se puede gastar menos, solo con hechos del historial: las categorías que más pesan en
 * los últimos 30 días, aumentos de suscripciones, exceso sobre el tope y cobros para revisar.
 * Describe el gasto; no recomienda productos financieros.
 */
export function dondeRecortar(datos: DatosOperativos, moneda: Moneda = "USD"): { respuesta: string; fuentes: string[] } {
  const desde = Date.parse(datos.al) - 30 * 24 * 60 * 60 * 1000;
  const pagos = pagosAlCorte(datos, moneda).filter((m) => Date.parse(m.fecha) >= desde);
  if (!pagos.length) return { respuesta: "No registraste pagos en " + moneda + " en los últimos 30 días.", fuentes: [] };

  const porCategoria = new Map<string, Movimiento[]>();
  for (const pago of pagos) porCategoria.set(pago.categoria, [...(porCategoria.get(pago.categoria) ?? []), pago]);
  const ranking = [...porCategoria]
    .map(([categoria, movimientos]) => ({ categoria, movimientos, suma: total(movimientos) }))
    .sort((a, b) => b.suma - a.suma)
    .slice(0, 2);
  const pesan = ranking.map((r) => r.categoria.toLowerCase() + " (" + importe(r.suma, moneda) + ")");

  const pistas: string[] = [];
  const fuentes = ranking.map((r) => [...r.movimientos].sort((a, b) => b.monto - a.monto)[0].id);
  const subs = detectarSuscripciones(datos, moneda);
  const aumento = subs.aumentos[0];
  if (aumento) {
    pistas.push(aumento.actual.destino.slice(0, 40) + " subió " + numero.format(aumento.porcentaje) + "% (" + importe(aumento.previo.monto, moneda) + " → " + importe(aumento.actual.monto, moneda) + ")");
    fuentes.push(aumento.actual.id);
  }
  if (subs.exceso) pistas.push("tus suscripciones están " + importe(subs.exceso, moneda) + " por encima de tu tope");
  const raros = datos.alertas.filter((a) => a.tipo === "duplicado" || a.tipo === "comercio_nuevo");
  if (raros.length) {
    pistas.push(raros.length + (raros.length === 1 ? " cobro que conviene revisar" : " cobros que conviene revisar"));
    fuentes.push(...raros.slice(0, 2).map((a) => a.movimientoId));
  }

  const lista = (items: string[]) => new Intl.ListFormat("es-AR").format(items);
  const respuesta =
    "En los últimos 30 días lo que más pesa es " + lista(pesan) + "." +
    (pistas.length ? " Por dónde empezar a gastar menos: " + lista(pistas) + "." : "");
  return { respuesta: respuesta.slice(0, 480), fuentes: [...new Set(fuentes)] };
}
