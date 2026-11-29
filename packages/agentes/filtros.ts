import { normalizarComercio } from "@belo/motor";
import type { Moneda, Movimiento } from "../../apps/web/lib/contrato/types";
import { monedaSchema } from "../../apps/web/lib/contrato/schemas";

export const textoConsulta = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const nombresMes = new RegExp("\\b(" + meses.join("|") + ")(?:\\s+(?:del?\\s+)?(\\d{4}))?\\b", "g");
const monedasISO = new Set<string>([...Intl.supportedValuesOf("currency"), "USDC", "USDT", "BTC", "ETH"]);
const monedasDisponibles = "Las monedas disponibles son USD, ARS y USDC. Elegí una de ellas.";
const nombresMoneda: Record<string, string> = {
  dolar: "USD", dolares: "USD", peso: "ARS", pesos: "ARS", euros: "EUR", euro: "EUR",
  "pesos argentinos": "ARS", "pesos mexicanos": "MXN", "pesos colombianos": "COP", "pesos chilenos": "CLP", "pesos uruguayos": "UYU",
  "dolares canadienses": "CAD", "dolares australianos": "AUD", "dolares estadounidenses": "USD",
  reales: "BRL", libras: "GBP", bitcoins: "BTC", bitcoin: "BTC",
};

interface Periodo {
  desde: number;
  hasta: number;
  etiqueta: string;
  mes: boolean;
}

export interface FiltrosPregunta {
  moneda?: Moneda;
  comercio?: { nombre: string; clave: string };
  periodo?: Periodo;
  suscripciones?: "solo" | "excluir" | "todas";
  umbral?: { operador: keyof typeof comparadores; monto: number };
  aviso?: string;
}

export const comparadores = {
  mayor: {
    texto: "de más de",
    patron: /\b(?:mas de|por encima de|mayor(?:es)? (?:a|que)|superior(?:es)? a|supera(?:n|ron)?|supero|pas(?:a(?:n|ron)?|o) de)\b/g,
    acepta: (pago: number, limite: number) => pago > limite,
  },
  menor: {
    texto: "de menos de",
    patron: /\b(?:menos de|por debajo de|menor(?:es)? (?:a|que)|inferior(?:es)? a)\b/g,
    acepta: (pago: number, limite: number) => pago < limite,
  },
  minimo: {
    texto: "de al menos",
    patron: /\b(?:al menos|como minimo)\b/g,
    acepta: (pago: number, limite: number) => pago >= limite,
  },
  maximo: {
    texto: "de hasta",
    patron: /\b(?:a lo sumo|como maximo)\b/g,
    acepta: (pago: number, limite: number) => pago <= limite,
  },
} as const;

function umbralDeConsulta(texto: string): FiltrosPregunta["umbral"] | string {
  let umbral: FiltrosPregunta["umbral"];
  for (const operador of Object.keys(comparadores) as (keyof typeof comparadores)[]) {
    for (const coincidencia of texto.matchAll(comparadores[operador].patron)) {
      const resto = texto.slice(coincidencia.index! + coincidencia[0].length);
      const importe = resto.match(/^\s+(?:(?:los|las)\s+)?(?:(?:usdc?|ars|ar\$|us\$|u\$s|\$)\s*)?(\d+(?:[.,]\d+)*)/i);
      if (!importe || /^\s*(?:%|veces|dias?|semanas?|meses|anos?|horas?)\b/.test(resto.slice(importe[0].length))) continue;
      const literal = importe[1];
      if (umbral) return "¿Qué único importe querés usar para filtrar los pagos?";
      const agrupado = /^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(literal);
      if (!agrupado && !/^\d+(?:[.,]\d{1,2})?$/.test(literal)) return "Escribí el importe con hasta dos decimales.";
      const monto = Number((agrupado ? literal.replaceAll(".", "") : literal).replace(",", "."));
      if (!Number.isSafeInteger(Math.round(monto * 100))) return "El importe queda fuera del rango de la consulta.";
      umbral = { operador, monto };
    }
  }
  return umbral;
}

export function seleccionDeSuscripciones(texto: string): FiltrosPregunta["suscripciones"] {
  if (/\b(?:pagos?|cargos?|cobros?) no recurrentes?\b/.test(texto)) return "excluir";
  const categoria = /\b(?:suscripcion(?:es)?|(?:pagos?|cargos?|cobros?) recurrentes?)\b/.exec(texto);
  if (!categoria) return;
  const antes = texto.slice(0, categoria.index).trimEnd();
  if (/\b(?:sin(?: (?:contar|incluir|considerar))?|excepto|salvo|excluyendo|exclui(?:r)?|descontando)(?: (?:las?|los?|mis))?$/.test(antes)) return "excluir";
  if (/\b(?:incluyendo|inclui(?:r)?|contando)(?: (?:las?|los?|mis))?$/.test(antes)) return "todas";
  return "solo";
}

export function retomaPagos(texto: string): boolean {
  return /\b(?:esos|estos|aquellos|dichos|los mismos) (?:pagos|gastos|cargos|cobros)\b|\b(?:esas|estas|las mismas) compras\b|\b(?:de|entre) (?:ellos|ellas)\b/.test(texto)
    || /^\s*¿?y (?:el promedio|la media|el total|cuantos fueron|cuantas fueron)\s*[?!.]*$/.test(texto);
}

function mesDeConsulta(al: string, anio: number, mes: number): Periodo {
  const desde = Date.UTC(anio, mes, 1);
  const fin = Date.UTC(anio, mes + 1, 1) - 1;
  const fecha = new Date(desde);
  return {
    desde, hasta: Math.min(fin, Date.parse(al)), mes: true,
    etiqueta: "en " + meses[fecha.getUTCMonth()] + " de " + fecha.getUTCFullYear(),
  };
}

function periodoDeConsulta(texto: string, al: string): Periodo | string | undefined {
  const corte = new Date(al);
  const anio = corte.getUTCFullYear();
  const mes = corte.getUTCMonth();
  const hoy = Date.UTC(anio, mes, corte.getUTCDate());
  const dia = 86_400_000;
  const periodos: Periodo[] = [];
  for (const match of texto.matchAll(nombresMes)) {
    const indice = meses.indexOf(match[1]);
    const ejercicio = match[2] ? Number(match[2]) : anio - Number(indice > mes);
    periodos.push(mesDeConsulta(al, ejercicio, indice));
  }
  if (/\b(?:mes (?:pasado|anterior)|ultimo mes calendario)\b/.test(texto)) periodos.push(mesDeConsulta(al, anio, mes - 1));
  if (/\b(?:este mes|mes (?:actual|en curso))\b/.test(texto)) periodos.push(mesDeConsulta(al, anio, mes));
  if (/\b(?:esta semana|ultimos (?:siete|7) dias)\b/.test(texto)) {
    periodos.push({ desde: hoy - 6 * dia, hasta: corte.getTime(), etiqueta: "en los últimos 7 días", mes: false });
  }
  if (/\bsemana (?:pasada|anterior)\b/.test(texto)) {
    const lunes = hoy - ((corte.getUTCDay() + 6) % 7) * dia;
    periodos.push({ desde: lunes - 7 * dia, hasta: lunes - 1, etiqueta: "la semana pasada", mes: false });
  }
  if (/\b(?:hoy|ayer)\b/.test(texto)) {
    const ayer = /\bayer\b/.test(texto);
    periodos.push({ desde: ayer ? hoy - dia : hoy, hasta: ayer ? hoy - 1 : corte.getTime(), etiqueta: ayer ? "ayer" : "hoy", mes: false });
  }
  const porFecha = new Set(periodos.map(p => p.desde + "/" + p.hasta));
  if (porFecha.size > 1 || /\b(?:desde|entre|trimestre|semestre|quincena|anteayer|anual|anoche|ano (?:pasado|actual)|este ano)\b|\b\d{1,4}[-/]\d{1,2}\b|\b\d{1,2}\s+de\s+[a-z]/.test(texto)
      || (!periodos.length && /\b(?:mes|meses|semana|semanas|dias|ano|anos|lunes|martes|miercoles|jueves|viernes|sabado|domingo|20\d{2})\b/.test(texto) && !/\ben suscripciones (?:por|al) mes\b/.test(texto))) {
    return "Podés consultar un mes calendario, los últimos siete días, la semana pasada, hoy o ayer. Elegí un solo período.";
  }
  return periodos[0];
}

export function filtrosDePregunta(mensaje: string, al: string, movimientos: Movimiento[], historialDesde?: string): FiltrosPregunta {
  const texto = textoConsulta(mensaje);
  const monedas = new Set<string>();
  if (/[€£¥₿]|\bR\$/i.test(mensaje)) return { aviso: monedasDisponibles };
  if (/\b(?:US\$|U\$S)/i.test(mensaje)) monedas.add("USD");
  if (/\bAR\$/i.test(mensaje)) monedas.add("ARS");
  for (const match of texto.matchAll(/\b(?:pesos (?:argentinos|mexicanos|colombianos|chilenos|uruguayos)|dolares (?:canadienses|australianos|estadounidenses)|dolares?|dolar|pesos?|euros?|reales|libras|bitcoins?|usd[ct]?|ars|eur|btc|eth|cop|mxn|brl|clp|gbp)\b/g)) {
    monedas.add(nombresMoneda[match[0]] ?? match[0].toUpperCase());
  }
  for (const match of mensaje.matchAll(/\b[A-Z]{3,4}\b/g)) {
    if (monedasISO.has(match[0])) monedas.add(match[0]);
  }
  for (const match of texto.matchAll(/\ben\s+([a-z]{3,4})\b/g)) {
    const codigo = match[1].toUpperCase();
    if (monedasISO.has(codigo)) monedas.add(codigo);
  }
  if ([...monedas].some(m => !monedaSchema.safeParse(m).success)) return { aviso: monedasDisponibles };
  if (monedas.size > 1) return { aviso: "Para esta consulta elegí una sola moneda: USD, ARS o USDC." };
  const moneda = monedaSchema.optional().parse([...monedas][0]);
  const umbral = umbralDeConsulta(texto);
  if (typeof umbral === "string") return { aviso: umbral };
  const textoPeriodo = texto.replace(/\bentre (?:ellos|ellas|(?:esos|estos|aquellos) pagos|(?:esas|estas) compras)\b/g, "");
  const periodo = periodoDeConsulta(textoPeriodo, al);
  if (typeof periodo === "string") return { aviso: periodo };
  if (periodo && (periodo.desde > periodo.hasta || (historialDesde && periodo.desde < Date.parse(historialDesde)))) {
    return { aviso: "Ese período queda fuera del historial disponible." };
  }
  const pregunta = " " + normalizarComercio(mensaje) + " ";
  const comercios = new Map<string, string>();
  for (const m of movimientos) {
    const clave = normalizarComercio(m.destino);
    if (clave && pregunta.includes(" " + clave + " ")) comercios.set(clave, m.destino);
  }
  if (comercios.size > 1) return { aviso: "Podés consultar un comercio por vez. ¿Cuál querés revisar?" };
  const [clave] = comercios.keys();
  const textoComercio = texto.replace(/\ben (?:promedio|total)\b\s*/g, "");
  const pedido = textoComercio.match(/\b(?:(?:solo|solamente|unicamente|pague|gaste|recibi)\s+(?:en|a|de)|(?:suscripciones|pagos|cobros)\s+(?:en|a|de))\s+([a-z]+)/)?.[1];
  if (!clave && pedido && !meses.includes(pedido) && !monedasISO.has(pedido.toUpperCase())
      && !(pedido in nombresMoneda) && !/^(?:el|la|los|las|mi|mis|este|esta|estos|estas|esos|esas|ellos|ellas|suscripciones|pagos|total|todo)$/.test(pedido)) {
    return { aviso: "No encontré ese comercio en el historial. Usá el nombre que figura en el movimiento." };
  }
  return {
    moneda,
    periodo,
    comercio: clave ? { clave, nombre: comercios.get(clave)! } : undefined,
    suscripciones: seleccionDeSuscripciones(texto),
    umbral,
  };
}
