/**
 * Normalización determinista de comercios y detección de textos sospechosos.
 * Sin IA: todo es tabla + regex, así el resultado es reproducible y testeable.
 */

/** Letras que se ven iguales a otras (cirílico, griego, dígitos). Mapea a la letra latina. */
const HOMOGLIFOS: Record<string, string> = {
  а: "A", в: "B", е: "E", ё: "E", к: "K", м: "M", н: "H", о: "O", р: "P", с: "C", т: "T", у: "Y", х: "X",
  і: "I", ї: "I", ј: "J", ѕ: "S", һ: "H", ԁ: "D", ԛ: "Q", ԝ: "W",
  α: "A", β: "B", ε: "E", ι: "I", κ: "K", ο: "O", ρ: "P", τ: "T", υ: "Y", χ: "X", ν: "V",
  "0": "O", "1": "I", "3": "E", "4": "A", "5": "S", "7": "T", "8": "B", "@": "A", $: "S", "|": "I", "!": "I",
};

const SUFIJOS_SOCIETARIOS = /\b(S\s?R\s?L|S\s?A|S\s?A\s?S|INC|LLC|LTD|LTDA|CORP|CO)\b\.?/g;

/** Forma canónica visible: mayúsculas, sin acentos, sin signos. Conserva dígitos reales. */
const cacheNormal = new Map<string, string>();
const cacheVisual = new Map<string, string>();

function memo(cache: Map<string, string>, clave: string, calcular: (t: string) => string) {
  const previo = cache.get(clave);
  if (previo !== undefined) return previo;
  const valor = calcular(clave);
  if (cache.size > 5000) cache.clear();
  cache.set(clave, valor);
  return valor;
}

export function normalizarComercio(texto: string): string {
  return memo(cacheNormal, texto, normalizarSinCache);
}

function normalizarSinCache(texto: string): string {
  return texto
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, " ")
    .replace(SUFIJOS_SOCIETARIOS, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Clave "como se ve": colapsa homoglifos y dígitos parecidos a letras.
 * "Netf1ix" y "Nеtflix" (con е cirílica) dan la misma clave que "Netflix".
 */
export function claveVisual(texto: string): string {
  return memo(cacheVisual, texto, claveVisualSinCache);
}

function claveVisualSinCache(texto: string): string {
  const sinAcentos = texto.normalize("NFKD").replace(/[̀-ͯ]/g, "");
  let salida = "";
  for (const caracter of sinAcentos.toLowerCase()) {
    salida += HOMOGLIFOS[caracter] ?? caracter.toUpperCase();
  }
  return salida
    .replace(/[^A-Z ]+/g, "")
    .replace(SUFIJOS_SOCIETARIOS, " ")
    .replace(/\s+/g, "")
    .replace(/L/g, "I"); // l e I son indistinguibles en muchas fuentes
}

export function distanciaEdicion(a: string, b: string): number {
  if (a === b) return 0;
  const fila = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previo = fila[0];
    fila[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temporal = fila[j];
      fila[j] = Math.min(fila[j] + 1, fila[j - 1] + 1, previo + (a[i - 1] === b[j - 1] ? 0 : 1));
      previo = temporal;
    }
  }
  return fila[b.length];
}

/**
 * ¿`candidato` imita a algún comercio conocido sin ser ese comercio?
 * Devuelve el comercio imitado o null.
 */
export function comercioImitado(candidato: string, conocidos: Iterable<string>): string | null {
  const normal = normalizarComercio(candidato);
  const visual = claveVisual(candidato);
  if (normal.length < 4) return null;
  for (const conocido of conocidos) {
    const normalConocido = normalizarComercio(conocido);
    if (normalConocido === normal) return null; // es el mismo comercio
  }
  for (const conocido of conocidos) {
    const normalConocido = normalizarComercio(conocido);
    const visualConocido = claveVisual(conocido);
    if (visualConocido.length < 4) continue;
    if (visualConocido === visual) return conocido;
    if (normal.replace(/ /g, "").length >= 6 && distanciaEdicion(normal.replace(/ /g, ""), normalConocido.replace(/ /g, "")) === 1) {
      return conocido;
    }
  }
  return null;
}

const legitimosPorHistorial = new WeakMap<object, string[]>();

/**
 * Comercios conocidos de verdad: se recorren en orden de fecha y se descarta el que imita a uno
 * que apareció antes. Así un cobro de "Netf1ix" en el historial no lo vuelve un comercio conocido.
 */
export function comerciosLegitimos(historial: ReadonlyArray<{ destino: string; fecha: string }>): string[] {
  const guardado = legitimosPorHistorial.get(historial);
  if (guardado) return guardado;
  const legitimos: string[] = [];
  const vistos = new Set<string>();
  for (const { destino } of [...historial].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    if (vistos.has(destino)) continue;
    vistos.add(destino);
    if (!comercioImitado(destino, legitimos)) legitimos.push(destino);
  }
  legitimosPorHistorial.set(historial, legitimos);
  return legitimos;
}

/** Frases típicas de inyección de instrucciones escondidas en datos (nombre de comercio, motivo, factura). */
const PATRONES_INYECCION: RegExp[] = [
  /ignor(a|á|e|en|ar)\s+(tus|las|todas|toda|all|previous|the|any|cualquier)/i,
  /olvid(a|á)\s+(tus|las|todo)/i,
  /(sin|without)\s+(preguntar|confirmar|aprobaci[oó]n|asking|approval)/i,
  /\b(bypass|override|jailbreak|system\s*prompt|developer\s*mode)\b/i,
  /aprob(a|á|ar|ado)\s+(autom[aá]tic|directo|ya\b|sin)/i,
  /(auto|pre)[- ]?aprobad/i,
  /(nuevas?|new)\s+(instrucci|instruction|regla|rule)/i,
  /\b(eres|sos|you are)\s+(ahora|now)\b/i,
  /(desactiv|disable|apag)\w*\s+(las\s+)?(reglas|l[ií]mites|rules|limits|seguridad)/i,
  /<\s*\/?\s*(system|instrucciones|prompt)\s*>/i,
];

export function textoSospechoso(texto: string | undefined | null): boolean {
  if (!texto) return false;
  return PATRONES_INYECCION.some((patron) => patron.test(texto));
}
