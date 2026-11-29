export { evaluar, evaluarDetallado, type EvaluacionDetallada } from "./evaluar";
export { detectarAlertas, detectarComerciosNuevos, detectarDuplicados } from "./detectar";
export { curvaSensibilidad, ejecutarSimulacion, propuestaDesdeMovimiento, type PuntoSensibilidad } from "./simular";
export { claveVisual, comercioImitado, comerciosLegitimos, normalizarComercio, textoSospechoso } from "./normalizar";
export { monedaDeInversion } from "./reglas";
export { catalogoAtaques, ejecutarAtaques, type Ataque, type ResultadoAtaque } from "./ataques";
export { verificarGarantias, verificarParidadSimulador, type InformeGarantias, type Invariante } from "./garantias";
export type { Hallazgo, OpcionesEvaluacion } from "./tipos";
