import { evaluar } from "./evaluar";
import type { CasoSimulado, Movimiento, Propuesta, Regla, ResultadoSimulacion } from "./tipos";

export const DIAS_SIMULADOS = 90;

const TIPO_PROPUESTA: Partial<Record<Movimiento["tipo"], Propuesta["tipo"]>> = {
  pago: "pago",
  transferencia: "transferencia",
  conversion: "conversion",
  inversion: "inversion",
};

/** Convierte un movimiento histórico de salida en la propuesta que el agente habría hecho. */
export function propuestaDesdeMovimiento(movimiento: Movimiento, monedaDestino?: Propuesta["moneda"]): Propuesta | null {
  const tipo = TIPO_PROPUESTA[movimiento.tipo];
  if (!tipo || movimiento.direccion !== "salida") return null;
  return {
    id: `prop-sim-${movimiento.id}`,
    tipo,
    destino: movimiento.destino,
    monto: movimiento.monto,
    moneda: movimiento.moneda,
    motivo: `Movimiento histórico de ${movimiento.destino}.`,
    agente: "sistema",
    creadaEn: movimiento.fecha,
    estado: "pendiente_evaluacion",
    metadata: {
      movimientoOrigenId: movimiento.id,
      comercio: movimiento.comercioNormalizado,
      ...(monedaDestino ? { monedaDestino } : {}),
    },
  };
}

/** Para conversiones, la moneda de destino es la de la entrada gemela en el mismo instante. */
function monedaDestinoDe(movimiento: Movimiento, todos: Movimiento[]): Propuesta["moneda"] | undefined {
  if (movimiento.tipo !== "conversion" && movimiento.tipo !== "inversion") return undefined;
  return todos.find((m) => m.direccion === "entrada" && m.fecha === movimiento.fecha && m.tipo === movimiento.tipo)?.moneda;
}

/**
 * Reproduce los últimos 90 días: cada salida se evalúa con exactamente el mismo evaluar()
 * que se usa en vivo, viendo solo el historial anterior a ese momento.
 */
export function ejecutarSimulacion(
  reglas: Regla[],
  movimientos: Movimiento[],
  opciones: { ahora?: Date; desde?: Date; dias?: number } = {},
): ResultadoSimulacion {
  const ordenados = [...movimientos].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id));
  const casos: CasoSimulado[] = [];
  let permitidas = 0;
  let preguntadas = 0;
  let bloqueadas = 0;
  const ultimo = ordenados.at(-1) ? new Date(ordenados.at(-1)!.fecha) : opciones.ahora ?? new Date();
  // Solo se simulan los últimos N días; lo anterior sirve de historial (comercios conocidos, precios previos).
  const desde = opciones.desde ?? new Date(Date.UTC(ultimo.getUTCFullYear(), ultimo.getUTCMonth(), ultimo.getUTCDate() - (opciones.dias ?? DIAS_SIMULADOS)));

  ordenados.forEach((movimiento, indice) => {
    if (new Date(movimiento.fecha).getTime() < desde.getTime()) return;
    const propuesta = propuestaDesdeMovimiento(movimiento, monedaDestinoDe(movimiento, ordenados));
    if (!propuesta) return;
    const previo = ordenados.slice(0, indice);
    const resultado = evaluar(propuesta, reglas, previo, {
      ahora: new Date(movimiento.fecha),
      incluirInactivas: true,
      esSuscripcion: movimiento.esSuscripcion,
    });
    if (resultado.decision === "permitir") permitidas++;
    else if (resultado.decision === "preguntar") preguntadas++;
    else bloqueadas++;
    casos.push({ movimientoId: movimiento.id, propuesta, resultado });
  });

  // Primero lo que necesita atención (bloqueos y preguntas), después lo permitido; dentro, lo más reciente arriba.
  const peso = { bloquear: 0, preguntar: 1, permitir: 2 } as const;
  casos.sort((a, b) => peso[a.resultado.decision] - peso[b.resultado.decision] || (b.propuesta?.creadaEn ?? "").localeCompare(a.propuesta?.creadaEn ?? ""));

  return {
    desde: desde.toISOString(),
    hasta: ultimo.toISOString(),
    permitidas,
    preguntadas,
    bloqueadas,
    casos,
    generadoEn: (opciones.ahora ?? new Date()).toISOString(),
  };
}

export interface PuntoSensibilidad {
  valor: number;
  permitidas: number;
  preguntadas: number;
  bloqueadas: number;
}

type TipoConUmbral = "max_por_pago" | "max_diario_destinatario" | "tope_suscripciones_mes" | "saldo_minimo" | "subida_precio";

/**
 * Curva de sensibilidad: corre el simulador con distintos valores de un umbral
 * para ver cuántas veces te habría preguntado o frenado con cada uno.
 */
export function curvaSensibilidad(
  reglas: Regla[],
  movimientos: Movimiento[],
  tipo: TipoConUmbral,
  valores: number[],
): PuntoSensibilidad[] {
  return valores.map((valor) => {
    const ajustadas = reglas.map((regla) => {
      if (regla.tipo !== tipo) return regla;
      const clave = regla.tipo === "subida_precio" ? "porcentaje" : "monto";
      return { ...regla, parametros: { ...regla.parametros, [clave]: valor } } as Regla;
    });
    const { permitidas, preguntadas, bloqueadas } = ejecutarSimulacion(ajustadas, movimientos);
    return { valor, permitidas, preguntadas, bloqueadas };
  });
}
