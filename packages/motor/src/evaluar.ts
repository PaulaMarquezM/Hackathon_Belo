import { normalizarComercio } from "./normalizar";
import { aplicarRegla, barrerasDeSistema, inversionSinAutorizacion, type ContextoEvaluacion } from "./reglas";
import type { Hallazgo, Movimiento, OpcionesEvaluacion, Propuesta, Regla, ResultadoEvaluacion } from "./tipos";

const LARGO_MAXIMO_EXPLICACION = 500;

export interface EvaluacionDetallada {
  resultado: ResultadoEvaluacion;
  /** Todo lo que encontró el motor, incluidos hallazgos de menor prioridad. */
  hallazgos: Hallazgo[];
  /** Cambios mínimos que habrían dado "permitir", en el orden de los hallazgos decisivos. */
  contrafactuales: string[];
}

function recortar(texto: string) {
  return texto.length <= LARGO_MAXIMO_EXPLICACION ? texto : `${texto.slice(0, LARGO_MAXIMO_EXPLICACION - 1).trimEnd()}…`;
}

/**
 * Motor determinista: misma entrada → mismo resultado. Sin IA, sin red, sin base de datos.
 * Prioridad obligatoria: bloquear → preguntar → permitir.
 */
export function evaluarDetallado(
  propuesta: Propuesta,
  reglas: Regla[],
  historial: Movimiento[],
  opciones: OpcionesEvaluacion = {},
): EvaluacionDetallada {
  const ahora = opciones.ahora ?? new Date(propuesta.creadaEn);
  const activas = opciones.incluirInactivas ? reglas : reglas.filter((r) => r.activa);
  const ctx: ContextoEvaluacion = {
    propuesta,
    historial,
    ahora,
    opciones,
    comercio: normalizarComercio(propuesta.metadata?.comercio ?? propuesta.destino),
  };

  const hallazgos: Hallazgo[] = [...barrerasDeSistema(ctx)];
  const sinAutorizacion = inversionSinAutorizacion(ctx, activas);
  if (sinAutorizacion) hallazgos.push(sinAutorizacion);
  for (const regla of activas) {
    const hallazgo = aplicarRegla(regla, ctx);
    if (hallazgo) hallazgos.push(hallazgo);
  }

  const bloqueos = hallazgos.filter((h) => h.decision === "bloquear");
  const preguntas = hallazgos.filter((h) => h.decision === "preguntar");
  const decisivos = bloqueos.length ? bloqueos : preguntas;
  const decision = bloqueos.length ? "bloquear" : preguntas.length ? "preguntar" : "permitir";
  const contrafactuales = decisivos.flatMap((h) => (h.contrafactual ? [h.contrafactual] : []));

  let explicacion: string;
  if (decision === "permitir") {
    explicacion = "Ninguna de tus reglas lo frena: está dentro de tus límites.";
  } else {
    const motivos = decisivos.map((h) => h.mensaje).join(" ");
    // Contrafactual conjunto solo cuando hay una única causa: con varias, cada una por separado sería engañosa.
    const siNo = decisivos.length === 1 && contrafactuales[0] ? ` ${contrafactuales[0]}` : "";
    explicacion = `${motivos}${siNo}`;
  }

  return {
    resultado: {
      decision,
      reglasAplicadas: [...new Set(decisivos.map((h) => h.reglaId))],
      explicacion: recortar(explicacion),
      evaluadoEn: (opciones.ahora ?? new Date()).toISOString(),
    },
    hallazgos,
    contrafactuales,
  };
}

export function evaluar(
  propuesta: Propuesta,
  reglas: Regla[],
  historial: Movimiento[],
  opciones: OpcionesEvaluacion = {},
): ResultadoEvaluacion {
  return evaluarDetallado(propuesta, reglas, historial, opciones).resultado;
}
