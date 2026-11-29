import { ejecutarSimulacion, normalizarComercio } from "@belo/motor";
import type { ComercioDeConfianza, Movimiento, Regla } from "@/lib/contrato/types";

/** Reglas que la confianza puede saltear: solo límites de monto. Nunca colchón, inversiones ni barreras de sistema. */
const TIPOS_CON_CONFIANZA = new Set<Regla["tipo"]>(["max_por_pago", "max_diario_destinatario"]);
const VECES_MINIMAS = 2;

export interface SugerenciaConfianza {
  destino: string;
  /** Monto más alto que se pagó; la confianza llega hasta acá y no más. */
  monto: number;
  moneda: "USD";
  veces: number;
  ultimaFecha: string;
}

/**
 * Busca comercios a los que, en los últimos 90 días, el motor te habría preguntado varias veces
 * solo por un límite de monto, y que igual pagaste. Son candidatos a pagarse directo, siempre con tu OK.
 */
export function sugerirConfianza(reglas: Regla[], movimientos: Movimiento[]): SugerenciaConfianza[] {
  const activas = reglas.filter((r) => r.activa);
  const porId = new Map(activas.map((r) => [r.id, r]));
  const yaConfiables = new Set(comerciosDeConfianza(activas).map((c) => normalizarComercio(c.destino)));
  const { casos } = ejecutarSimulacion(activas, movimientos);

  const grupos = new Map<string, SugerenciaConfianza>();
  for (const caso of casos) {
    const { propuesta, resultado } = caso;
    if (!propuesta || (propuesta.tipo !== "pago" && propuesta.tipo !== "transferencia") || propuesta.moneda !== "USD" || resultado.decision !== "preguntar") continue;
    // Solo cuenta si TODO lo que frenó fueron límites de monto: un comercio nuevo o un duplicado no se "gana".
    const soloMontos = resultado.reglasAplicadas.length > 0 && resultado.reglasAplicadas.every((id) => {
      const regla = porId.get(id);
      return regla !== undefined && TIPOS_CON_CONFIANZA.has(regla.tipo);
    });
    if (!soloMontos) continue;
    const clave = normalizarComercio(propuesta.destino);
    if (yaConfiables.has(clave)) continue;
    const previo = grupos.get(clave);
    grupos.set(clave, {
      destino: previo?.destino ?? propuesta.destino,
      monto: Math.max(previo?.monto ?? 0, propuesta.monto),
      moneda: "USD",
      veces: (previo?.veces ?? 0) + 1,
      ultimaFecha: !previo || propuesta.creadaEn > previo.ultimaFecha ? propuesta.creadaEn : previo.ultimaFecha,
    });
  }
  return [...grupos.values()].filter((g) => g.veces >= VECES_MINIMAS).sort((a, b) => b.veces - a.veces || b.monto - a.monto);
}

/** Comercios de confianza vigentes (los guarda la regla de pago grande). */
export function comerciosDeConfianza(reglas: Regla[]): ComercioDeConfianza[] {
  const regla = reglas.find((r) => r.activa && r.tipo === "max_por_pago");
  return regla?.tipo === "max_por_pago" ? (regla.parametros.confianza ?? []) : [];
}

/**
 * Da o quita confianza a un comercio en las dos reglas de monto. Devuelve las reglas nuevas;
 * si no hay reglas de monto activas, no cambia nada.
 */
export function cambiarConfianza(reglas: Regla[], destino: string, monto: number | null): Regla[] {
  const clave = normalizarComercio(destino);
  return reglas.map((regla) => {
    if (!regla.activa || (regla.tipo !== "max_por_pago" && regla.tipo !== "max_diario_destinatario")) return regla;
    const resto = (regla.parametros.confianza ?? []).filter((c) => normalizarComercio(c.destino) !== clave);
    const confianza = monto === null ? resto : [...resto, { destino, monto }];
    const { confianza: _previa, ...parametros } = regla.parametros;
    return { ...regla, parametros: confianza.length ? { ...parametros, confianza } : parametros } as Regla;
  });
}
