export type Moneda = "USD" | "ARS" | "USDC";

export type TipoPropuesta =
  | "pago"
  | "transferencia"
  | "conversion"
  | "inversion"
  | "congelar_tarjeta";

export type AgenteId =
  | "orquestador"
  | "analista"
  | "suscripciones"
  | "seguridad"
  | "ahorro_inversion"
  | "sistema";

export type EstadoPropuesta =
  | "borrador"
  | "pendiente_evaluacion"
  | "bloqueada"
  | "requiere_revision"
  | "apta_para_cotizar"
  | "cotizada"
  | "aprobada_externamente"
  | "rechazada"
  | "expirada"
  | "ejecutada"
  | "cancelada";

export interface Propuesta {
  id: string;
  tipo: TipoPropuesta;
  destino: string;
  monto: number;
  moneda: Moneda;
  motivo: string;
  agente: AgenteId;
  creadaEn: string;
  estado: EstadoPropuesta;
  metadata?: {
    monedaDestino?: Moneda;
    tasaReferenciaAnual?: number;
    porcentajeImpuestos?: number;
    gastoFijo?: number;
    colchonObjetivo?: number;
    movimientoOrigenId?: string;
    cotizacionId?: string;
    comercio?: string;
  };
}

export type DecisionMotor = "permitir" | "preguntar" | "bloquear";

export interface ResultadoEvaluacion {
  decision: DecisionMotor;
  reglasAplicadas: string[];
  explicacion: string;
  evaluadoEn: string;
}

export interface ReglaBase {
  id: string;
  activa: boolean;
  origenDilemaId: string;
  creadaEn: string;
}

/** Comercio que se ganó tu confianza: se le paga directo hasta este monto aunque supere el límite general. */
export interface ComercioDeConfianza {
  destino: string;
  monto: number;
}

export interface ReglaMaxPorPago extends ReglaBase {
  tipo: "max_por_pago";
  parametros: { monto: number; moneda: Moneda; confianza?: ComercioDeConfianza[] };
}

export interface ReglaMaxDiarioDestinatario extends ReglaBase {
  tipo: "max_diario_destinatario";
  parametros: { monto: number; moneda: Moneda; destino: string; confianza?: ComercioDeConfianza[] };
}

export interface ReglaDestinatarioNuevo extends ReglaBase {
  tipo: "destinatario_nuevo";
  parametros: Record<string, never>;
}

export interface ReglaSubidaPrecio extends ReglaBase {
  tipo: "subida_precio";
  parametros: { porcentaje: number; destino?: string };
}

export interface ReglaTopeSuscripcionesMes extends ReglaBase {
  tipo: "tope_suscripciones_mes";
  parametros: { monto: number; moneda: Moneda };
}

export interface ReglaSaldoMinimo extends ReglaBase {
  tipo: "saldo_minimo";
  parametros: { monto: number; moneda: Moneda };
}

export interface ReglaInversionAutorizada extends ReglaBase {
  tipo: "inversion_autorizada";
  parametros: { productos: Moneda[]; topeVolatiles: number };
}

export type Regla =
  | ReglaMaxPorPago
  | ReglaMaxDiarioDestinatario
  | ReglaDestinatarioNuevo
  | ReglaSubidaPrecio
  | ReglaTopeSuscripcionesMes
  | ReglaSaldoMinimo
  | ReglaInversionAutorizada;

export interface Dilema {
  id: string;
  orden: 1 | 2 | 3 | 4 | 5 | 6;
  titulo: string;
  situacion: string;
  opciones: Array<{ id: string; etiqueta: string; efectoEsperado: string }>;
}

export interface RespuestaDilema {
  dilemaId: string;
  opcionId: string;
}

export interface BorradorReglas {
  reglas: Regla[];
  explicaciones: Array<{ reglaId: string; dilemaId: string; texto: string }>;
}

export type TipoMovimiento =
  | "ingreso"
  | "pago"
  | "transferencia"
  | "conversion"
  | "inversion"
  | "reembolso"
  | "comision";

export interface Movimiento {
  id: string;
  fecha: string;
  tipo: TipoMovimiento;
  destino: string;
  comercioNormalizado: string;
  monto: number;
  moneda: Moneda;
  direccion: "entrada" | "salida";
  categoria: string;
  esSuscripcion?: boolean;
  propuestaId?: string;
}

export interface Saldo {
  moneda: Moneda;
  disponible: number;
}

export interface TasaRendimiento {
  moneda: Moneda;
  tasaAnualReferencia: number;
  variable: true;
  riesgo: "bajo" | "medio" | "alto";
  actualizadoEn: string;
}

export interface AlertaSeguridad {
  tipo: "duplicado" | "comercio_nuevo";
  movimientoId: string;
  explicacion: string;
  propuesta?: Propuesta;
}

export interface CasoSimulado {
  movimientoId: string;
  propuesta?: Propuesta;
  resultado: ResultadoEvaluacion;
}

export interface ResultadoSimulacion {
  desde: string;
  hasta: string;
  permitidas: number;
  preguntadas: number;
  bloqueadas: number;
  casos: CasoSimulado[];
  generadoEn: string;
}

export interface Decision {
  id: string;
  propuestaId: string;
  decision: DecisionMotor;
  reglasAplicadas: string[];
  explicacion: string;
  aprobadaPor: string | null;
  creadaEn: string;
  reevaluacion: boolean;
}

export type EstadoCotizacion = "pendiente" | "confirmada" | "rechazada" | "expirada" | "ejecutada";

export interface CotizacionOperacion {
  id: string;
  propuestaId: string;
  destino: string;
  monto: number;
  moneda: Moneda;
  comision: number;
  estado: EstadoCotizacion;
  approvalUrl: string;
  expiraEn: string;
  creadaEn: string;
  origen: "belo" | "mock";
  idExterno: string | null;
}

export interface Recibo {
  id: string;
  propuestaId: string;
  decisionId: string;
  texto: string;
  estado: "ejecutado" | "bloqueado" | "rechazado" | "expirado";
  monto: number;
  moneda: Moneda;
  reglasAplicadas: string[];
  aprobadoPor: string | null;
  creadoEn: string;
}

export interface AuthSignInResponse {
  usuario: { id: string; nombre: string; modo: "simulado" | "real" };
}

export interface AccountBalancesResponse {
  saldos: Saldo[];
}

export interface AccountActivityResponse {
  movimientos: Movimiento[];
  desde: string;
  hasta: string;
}

export interface AccountYieldsResponse {
  tasas: TasaRendimiento[];
}

export interface ExchangeFxRequest {
  monto: number;
  monedaOrigen: Moneda;
  monedaDestino: Moneda;
  propuestaId: string;
}

export interface ExchangeFxResponse {
  cotizacion: CotizacionOperacion;
  tasaCambio: number;
}

export interface CardManageRequest {
  accion: "emitir" | "usar" | "congelar";
  propuestaId: string;
  destino?: string;
  monto?: number;
  moneda?: Moneda;
}

export interface CardManageResponse {
  cotizacion: CotizacionOperacion;
  tarjetaEstado: "activa" | "congelada";
}

export interface CotizarTransferenciaRequest {
  destino: string;
  monto: number;
  moneda: Moneda;
  propuestaId: string;
}

export interface BeloEstadoResponse {
  modo: "real" | "mock";
  conectado: boolean;
}

export interface TransactionApproveRequest {
  cotizacionId: string;
  aprobadoPor: string;
}

export interface TransactionApproveResponse {
  movimiento: Movimiento;
  cotizacion: CotizacionOperacion;
}

export interface McpError {
  code:
    | "COTIZACION_NO_ENCONTRADA"
    | "COTIZACION_EXPIRADA"
    | "COTIZACION_NO_CONFIRMADA"
    | "COTIZACION_YA_EJECUTADA"
    | "REGLA_REEVALUADA_BLOQUEA"
    | "BELO_NO_CONECTADO"
    | "BELO_SIN_PERMISO"
    | "BELO_RATE_LIMIT"
    | "MONTO_SUPERA_TOPE_REAL";
  message: string;
}
