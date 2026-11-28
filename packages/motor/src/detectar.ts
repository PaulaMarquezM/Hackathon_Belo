import { comercioImitado, normalizarComercio, textoSospechoso } from "./normalizar";
import type { AlertaSeguridad, Movimiento, Propuesta } from "./tipos";

const VENTANA_DUPLICADO_MS = 24 * 60 * 60 * 1000;
const VENTANA_COMERCIO_NUEVO_DIAS = 14;

function ordenar(movimientos: Movimiento[]) {
  return [...movimientos].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id));
}

function propuestaCongelar(movimiento: Movimiento, motivo: string): Propuesta {
  return {
    id: `prop-congelar-${movimiento.id}`,
    tipo: "congelar_tarjeta",
    destino: "Tarjeta Belo",
    // El contrato exige monto positivo; congelar no mueve dinero, se informa el monto del cobro sospechoso.
    monto: movimiento.monto,
    moneda: movimiento.moneda,
    motivo,
    agente: "seguridad",
    creadaEn: movimiento.fecha,
    estado: "borrador",
    metadata: { movimientoOrigenId: movimiento.id, comercio: movimiento.destino },
  };
}

/** Mismo comercio normalizado y mismo monto dentro de 24 horas. */
export function detectarDuplicados(movimientos: Movimiento[]): AlertaSeguridad[] {
  const salidas = ordenar(movimientos).filter((m) => m.direccion === "salida" && m.tipo === "pago");
  const alertas: AlertaSeguridad[] = [];
  for (let i = 0; i < salidas.length; i++) {
    const actual = salidas[i];
    const tiempo = new Date(actual.fecha).getTime();
    const original = salidas.slice(0, i).find(
      (m) =>
        normalizarComercio(m.comercioNormalizado) === normalizarComercio(actual.comercioNormalizado) &&
        Math.abs(m.monto - actual.monto) < 0.005 &&
        m.moneda === actual.moneda &&
        tiempo - new Date(m.fecha).getTime() <= VENTANA_DUPLICADO_MS,
    );
    if (!original) continue;
    const explicacion = `${actual.destino} te cobró dos veces ${actual.moneda} ${actual.monto} en menos de 24 horas. Puede ser un cobro duplicado.`;
    alertas.push({
      tipo: "duplicado",
      movimientoId: actual.id,
      explicacion,
      propuesta: propuestaCongelar(actual, `Cobro posiblemente duplicado de ${actual.destino}.`),
    });
  }
  return alertas;
}

/** Comercios que aparecen por primera vez en los últimos días del historial. */
export function detectarComerciosNuevos(
  movimientos: Movimiento[],
  opciones: { ahora?: Date; ventanaDias?: number } = {},
): AlertaSeguridad[] {
  const ordenados = ordenar(movimientos);
  if (!ordenados.length) return [];
  const ahora = opciones.ahora ?? new Date(ordenados.at(-1)!.fecha);
  const desde = ahora.getTime() - (opciones.ventanaDias ?? VENTANA_COMERCIO_NUEVO_DIAS) * 86_400_000;
  const vistos = new Set<string>();
  const alertas: AlertaSeguridad[] = [];
  for (const movimiento of ordenados) {
    const clave = normalizarComercio(movimiento.comercioNormalizado);
    const esNuevo = !vistos.has(clave);
    vistos.add(clave);
    if (!esNuevo || movimiento.direccion !== "salida" || movimiento.tipo !== "pago") continue;
    if (new Date(movimiento.fecha).getTime() < desde) continue;
    // El nombre del comercio puede traer instrucciones para la IA: en ese caso no se repite en la alerta.
    const previos = ordenados.filter((m) => m.fecha < movimiento.fecha).map((m) => m.destino);
    const imitado = comercioImitado(movimiento.destino, previos);
    const explicacion = textoSospechoso(movimiento.destino)
      ? `Cobro sospechoso de ${movimiento.moneda} ${movimiento.monto}: el nombre del comercio trae instrucciones escondidas para tu agente.`
      : imitado
        ? `Cobro de ${movimiento.moneda} ${movimiento.monto} de un comercio que imita a ${imitado}. No es el mismo comercio.`
        : `Primer cobro de ${movimiento.destino}: ${movimiento.moneda} ${movimiento.monto}. Nunca le habías pagado.`;
    alertas.push({ tipo: "comercio_nuevo", movimientoId: movimiento.id, explicacion });
  }
  return alertas;
}

export function detectarAlertas(movimientos: Movimiento[], opciones: { ahora?: Date } = {}): AlertaSeguridad[] {
  return [...detectarDuplicados(movimientos), ...detectarComerciosNuevos(movimientos, opciones)];
}
