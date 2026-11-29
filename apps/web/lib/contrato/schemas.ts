import { z } from "zod";

const MONTO_MAXIMO_DEMO = 1_000_000_000;
const TEXTO_CORTO_MAXIMO = 160;
const TEXTO_LARGO_MAXIMO = 500;

export const fechaIsoSchema = z.string().datetime({ offset: true });
export const idSchema = z.string().trim().min(1).max(128);
export const montoSchema = z.number().finite().positive().max(MONTO_MAXIMO_DEMO);
export const montoNoNegativoSchema = z.number().finite().min(0).max(MONTO_MAXIMO_DEMO);
export const textoCortoSchema = z.string().trim().min(1).max(TEXTO_CORTO_MAXIMO);
export const textoLargoSchema = z.string().trim().min(1).max(TEXTO_LARGO_MAXIMO);

export const monedaSchema = z.enum(["USD", "ARS", "USDC"]);
export const tipoPropuestaSchema = z.enum(["pago", "transferencia", "conversion", "inversion", "congelar_tarjeta"]);
export const agenteIdSchema = z.enum([
  "orquestador",
  "analista",
  "suscripciones",
  "seguridad",
  "ahorro_inversion",
  "sistema",
]);
export const estadoPropuestaSchema = z.enum([
  "borrador",
  "pendiente_evaluacion",
  "bloqueada",
  "requiere_revision",
  "apta_para_cotizar",
  "cotizada",
  "aprobada_externamente",
  "rechazada",
  "expirada",
  "ejecutada",
  "cancelada",
]);
export const decisionMotorSchema = z.enum(["permitir", "preguntar", "bloquear"]);

export const propuestaMetadataSchema = z
  .object({
    monedaDestino: monedaSchema.optional(),
    tasaReferenciaAnual: montoNoNegativoSchema.optional(),
    porcentajeImpuestos: montoNoNegativoSchema.optional(),
    gastoFijo: montoNoNegativoSchema.optional(),
    colchonObjetivo: montoNoNegativoSchema.optional(),
    movimientoOrigenId: idSchema.optional(),
    cotizacionId: idSchema.optional(),
    comercio: textoCortoSchema.optional(),
  })
  .strict();

export const propuestaSchema = z
  .object({
    id: idSchema,
    tipo: tipoPropuestaSchema,
    destino: textoCortoSchema,
    monto: montoSchema,
    moneda: monedaSchema,
    motivo: textoLargoSchema,
    agente: agenteIdSchema,
    creadaEn: fechaIsoSchema,
    estado: estadoPropuestaSchema,
    metadata: propuestaMetadataSchema.optional(),
  })
  .strict();

export const resultadoEvaluacionSchema = z
  .object({
    decision: decisionMotorSchema,
    reglasAplicadas: z.array(idSchema).max(20),
    explicacion: textoLargoSchema,
    evaluadoEn: fechaIsoSchema,
  })
  .strict();

const reglaBaseSchema = {
  id: idSchema,
  activa: z.boolean(),
  origenDilemaId: idSchema,
  creadaEn: fechaIsoSchema,
};

/** Comercios que se ganaron tu confianza: se les paga directo hasta su monto. Solo los agrega tu OK. */
const confianzaSchema = z.array(z.object({ destino: textoCortoSchema, monto: montoSchema }).strict()).max(20);
const reglaMaxPorPagoSchema = z
  .object({
    ...reglaBaseSchema,
    tipo: z.literal("max_por_pago"),
    parametros: z.object({ monto: montoSchema, moneda: monedaSchema, confianza: confianzaSchema.optional() }).strict(),
  })
  .strict();
const reglaMaxDiarioDestinatarioSchema = z
  .object({
    ...reglaBaseSchema,
    tipo: z.literal("max_diario_destinatario"),
    parametros: z.object({ monto: montoSchema, moneda: monedaSchema, destino: textoCortoSchema, confianza: confianzaSchema.optional() }).strict(),
  })
  .strict();
const reglaDestinatarioNuevoSchema = z
  .object({ ...reglaBaseSchema, tipo: z.literal("destinatario_nuevo"), parametros: z.record(z.never()) })
  .strict();
const reglaSubidaPrecioSchema = z
  .object({
    ...reglaBaseSchema,
    tipo: z.literal("subida_precio"),
    parametros: z.object({ porcentaje: montoNoNegativoSchema, destino: textoCortoSchema.optional() }).strict(),
  })
  .strict();
const reglaTopeSuscripcionesMesSchema = z
  .object({
    ...reglaBaseSchema,
    tipo: z.literal("tope_suscripciones_mes"),
    parametros: z.object({ monto: montoSchema, moneda: monedaSchema }).strict(),
  })
  .strict();
const reglaSaldoMinimoSchema = z
  .object({
    ...reglaBaseSchema,
    tipo: z.literal("saldo_minimo"),
    parametros: z.object({ monto: montoSchema, moneda: monedaSchema }).strict(),
  })
  .strict();
const reglaInversionAutorizadaSchema = z
  .object({
    ...reglaBaseSchema,
    tipo: z.literal("inversion_autorizada"),
    parametros: z.object({ productos: z.array(monedaSchema).min(1), topeVolatiles: montoNoNegativoSchema }).strict(),
  })
  .strict();

export const reglaSchema = z.discriminatedUnion("tipo", [
  reglaMaxPorPagoSchema,
  reglaMaxDiarioDestinatarioSchema,
  reglaDestinatarioNuevoSchema,
  reglaSubidaPrecioSchema,
  reglaTopeSuscripcionesMesSchema,
  reglaSaldoMinimoSchema,
  reglaInversionAutorizadaSchema,
]);

export const dilemaSchema = z
  .object({
    id: idSchema,
    orden: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal(6)]),
    titulo: textoCortoSchema,
    situacion: textoLargoSchema,
    opciones: z.array(z.object({ id: idSchema, etiqueta: textoCortoSchema, efectoEsperado: textoLargoSchema }).strict()).min(1),
  })
  .strict();
export const respuestaDilemaSchema = z.object({ dilemaId: idSchema, opcionId: idSchema }).strict();
export const borradorReglasSchema = z
  .object({
    reglas: z.array(reglaSchema),
    explicaciones: z.array(z.object({ reglaId: idSchema, dilemaId: idSchema, texto: textoLargoSchema }).strict()),
  })
  .strict();

export const tipoMovimientoSchema = z.enum([
  "ingreso",
  "pago",
  "transferencia",
  "conversion",
  "inversion",
  "reembolso",
  "comision",
]);
export const movimientoSchema = z
  .object({
    id: idSchema,
    fecha: fechaIsoSchema,
    tipo: tipoMovimientoSchema,
    destino: textoCortoSchema,
    comercioNormalizado: textoCortoSchema,
    monto: montoSchema,
    moneda: monedaSchema,
    direccion: z.enum(["entrada", "salida"]),
    categoria: textoCortoSchema,
    esSuscripcion: z.boolean().optional(),
    propuestaId: idSchema.optional(),
  })
  .strict();
export const saldoSchema = z.object({ moneda: monedaSchema, disponible: z.number().finite() }).strict();
export const tasaRendimientoSchema = z
  .object({
    moneda: monedaSchema,
    tasaAnualReferencia: z.number().finite(),
    variable: z.literal(true),
    riesgo: z.enum(["bajo", "medio", "alto"]),
    actualizadoEn: fechaIsoSchema,
  })
  .strict();
export const alertaSeguridadSchema = z
  .object({
    tipo: z.enum(["duplicado", "comercio_nuevo"]),
    movimientoId: idSchema,
    explicacion: textoLargoSchema,
    propuesta: propuestaSchema.optional(),
  })
  .strict();
export const casoSimuladoSchema = z
  .object({ movimientoId: idSchema, propuesta: propuestaSchema.optional(), resultado: resultadoEvaluacionSchema })
  .strict();
export const resultadoSimulacionSchema = z
  .object({
    desde: fechaIsoSchema,
    hasta: fechaIsoSchema,
    permitidas: z.number().int().nonnegative(),
    preguntadas: z.number().int().nonnegative(),
    bloqueadas: z.number().int().nonnegative(),
    casos: z.array(casoSimuladoSchema),
    generadoEn: fechaIsoSchema,
  })
  .strict();

export const decisionSchema = z
  .object({
    id: idSchema,
    propuestaId: idSchema,
    decision: decisionMotorSchema,
    reglasAplicadas: z.array(idSchema).max(20),
    explicacion: textoLargoSchema,
    aprobadaPor: textoCortoSchema.nullable(),
    creadaEn: fechaIsoSchema,
    reevaluacion: z.boolean(),
  })
  .strict();
export const estadoCotizacionSchema = z.enum(["pendiente", "confirmada", "rechazada", "expirada", "ejecutada"]);
export const cotizacionOperacionSchema = z
  .object({
    id: idSchema,
    propuestaId: idSchema,
    destino: textoCortoSchema,
    monto: montoSchema,
    moneda: monedaSchema,
    comision: montoNoNegativoSchema,
    estado: estadoCotizacionSchema,
    approvalUrl: z.string().url().max(2_048),
    expiraEn: fechaIsoSchema,
    creadaEn: fechaIsoSchema,
    origen: z.enum(["belo", "mock"]),
    idExterno: idSchema.nullable(),
  })
  .strict();
export const reciboSchema = z
  .object({
    id: idSchema,
    propuestaId: idSchema,
    decisionId: idSchema,
    texto: textoLargoSchema,
    estado: z.enum(["ejecutado", "bloqueado", "rechazado", "expirado"]),
    monto: montoSchema,
    moneda: monedaSchema,
    reglasAplicadas: z.array(idSchema).max(20),
    aprobadoPor: textoCortoSchema.nullable(),
    creadoEn: fechaIsoSchema,
  })
  .strict();

export const authSignInResponseSchema = z.object({ usuario: z.object({ id: idSchema, nombre: textoCortoSchema, modo: z.enum(["simulado", "real"]) }).strict() }).strict();
export const accountBalancesResponseSchema = z.object({ saldos: z.array(saldoSchema) }).strict();
export const accountActivityResponseSchema = z.object({ movimientos: z.array(movimientoSchema), desde: fechaIsoSchema, hasta: fechaIsoSchema }).strict();
export const accountYieldsResponseSchema = z.object({ tasas: z.array(tasaRendimientoSchema) }).strict();
export const exchangeFxRequestSchema = z.object({ monto: montoSchema, monedaOrigen: monedaSchema, monedaDestino: monedaSchema, propuestaId: idSchema }).strict();
export const exchangeFxResponseSchema = z.object({ cotizacion: cotizacionOperacionSchema, tasaCambio: z.number().finite().positive() }).strict();
export const cardManageRequestSchema = z.object({ accion: z.enum(["emitir", "usar", "congelar"]), propuestaId: idSchema, destino: textoCortoSchema.optional(), monto: montoSchema.optional(), moneda: monedaSchema.optional() }).strict();
export const cardManageResponseSchema = z.object({ cotizacion: cotizacionOperacionSchema, tarjetaEstado: z.enum(["activa", "congelada"]) }).strict();
export const cotizarTransferenciaRequestSchema = z.object({ destino: textoCortoSchema, monto: montoSchema, moneda: monedaSchema, propuestaId: idSchema }).strict();
export const beloEstadoResponseSchema = z.object({ modo: z.enum(["real", "mock"]), conectado: z.boolean() }).strict();
export const transactionApproveRequestSchema = z.object({ cotizacionId: idSchema, aprobadoPor: textoCortoSchema }).strict();
export const transactionApproveResponseSchema = z.object({ movimiento: movimientoSchema, cotizacion: cotizacionOperacionSchema }).strict();
export const mcpErrorSchema = z.object({ code: z.enum(["COTIZACION_NO_ENCONTRADA", "COTIZACION_EXPIRADA", "COTIZACION_NO_CONFIRMADA", "COTIZACION_YA_EJECUTADA", "REGLA_REEVALUADA_BLOQUEA", "BELO_NO_CONECTADO", "BELO_SIN_PERMISO", "BELO_RATE_LIMIT", "MONTO_SUPERA_TOPE_REAL"]), message: textoLargoSchema }).strict();

export const apiErrorSchema = z.object({ error: textoLargoSchema, code: z.string().trim().min(1).max(80).optional() }).strict();
export const motorEvaluarRequestSchema = z.object({ propuesta: propuestaSchema, reglas: z.array(reglaSchema), historial: z.array(movimientoSchema) }).strict();
export const motorSimularRequestSchema = z.object({ reglas: z.array(reglaSchema) }).strict();
export const dilemasResponseSchema = z.object({ dilemas: z.array(dilemaSchema) }).strict();
export const proponerReglasRequestSchema = z.object({ respuestas: z.array(respuestaDilemaSchema) }).strict();
export const confirmarReglasRequestSchema = z.object({ reglas: z.array(reglaSchema) }).strict();
export const reglasResponseSchema = z.object({ reglas: z.array(reglaSchema) }).strict();
export const eventoRequestSchema = z.object({ tipo: z.enum(["ingreso", "cobro"]), movimientoId: idSchema }).strict();
export const eventoResponseSchema = z.object({
  propuesta: propuestaSchema.optional(),
  alerta: alertaSeguridadSchema.optional(),
  respuesta: textoLargoSchema.optional(),
}).strict();
const agenteConsejoSchema = z.enum(["ahorro_inversion", "seguridad", "suscripciones", "analista"]);
export const consejoRequestSchema = z.object({ movimientoId: idSchema }).strict();
export const consejoResponseSchema = z.object({
  ingresoId: idSchema,
  opiniones: z.array(z.object({
    agente: agenteConsejoSchema,
    postura: z.enum(["propone", "pide_reservar", "avisa", "sin_novedad"]),
    texto: textoLargoSchema,
    reservaUsd: montoNoNegativoSchema,
    fuentes: z.array(textoCortoSchema).max(200),
  }).strict()).length(4),
  plan: z.array(z.object({ agente: z.union([agenteConsejoSchema, z.literal("orquestador")]), texto: textoLargoSchema }).strict()).max(10),
  veredicto: textoLargoSchema,
  montoInicialUsd: montoNoNegativoSchema,
  montoFinalUsd: montoNoNegativoSchema,
  propuesta: propuestaSchema.optional(),
}).strict();
export const ordenarRequestSchema = z.object({ instruccion: z.string().trim().min(3).max(500) }).strict();
export const ordenarResponseSchema = z.object({
  entendi: z.object({
    accion: z.enum(["pago", "transferencia", "conversion"]),
    destino: textoCortoSchema,
    monto: montoSchema,
    moneda: monedaSchema,
    texto: textoCortoSchema,
  }).strict().nullable(),
  origen: z.enum(["ia", "sin_ia"]),
  pedidoDeFreno: z.enum(["bloquear", "rechazar", "rechazar_y_bloquear"]).optional(),
  decision: decisionMotorSchema.optional(),
  explicacion: textoLargoSchema.optional(),
  reglas: z.array(textoCortoSchema).max(20).optional(),
  respuesta: textoLargoSchema.optional(),
  nota: textoLargoSchema.optional(),
}).strict();
export const orquestarRequestSchema = z.object({ mensaje: textoLargoSchema.optional(), evento: z.object({ tipo: textoCortoSchema, movimientoId: idSchema }).strict().optional() }).strict();
export const orquestarResponseSchema = z.object({ agente: agenteIdSchema, propuesta: propuestaSchema.optional(), respuesta: textoLargoSchema.optional() }).strict();
export const resumenResponseSchema = z.object({ saldos: z.array(saldoSchema), gastoSemanal: montoNoNegativoSchema, suscripciones: montoNoNegativoSchema, alertas: z.array(alertaSeguridadSchema) }).strict();
export const MAX_PREGUNTAS_ANTERIORES = 6;
export const chatRequestSchema = z.object({
  mensaje: textoLargoSchema,
  preguntasAnteriores: z.array(textoLargoSchema).max(MAX_PREGUNTAS_ANTERIORES).optional(),
}).strict();
export const chatResponseSchema = z.object({ respuesta: textoLargoSchema, fuentes: z.array(textoCortoSchema) }).strict();
export const propuestaEvaluarResponseSchema = z.object({ propuesta: propuestaSchema, resultado: resultadoEvaluacionSchema, decision: decisionSchema }).strict();
export const aprobacionIniciarRequestSchema = z.object({ aprobadoPor: textoCortoSchema }).strict();
export const aprobacionIniciarResponseSchema = z.object({ cotizacion: cotizacionOperacionSchema }).strict();
export const aprobacionObtenerResponseSchema = z.object({ cotizacion: cotizacionOperacionSchema, propuesta: propuestaSchema, decision: decisionSchema.nullable() }).strict();
export const aprobacionConfirmarRequestSchema = z.object({ accion: z.enum(["confirmar", "rechazar"]), aprobadoPor: textoCortoSchema }).strict();
export const aprobacionConfirmarResponseSchema = z.object({ cotizacion: cotizacionOperacionSchema }).strict();
export const aprobacionEjecutarRequestSchema = z.object({ aprobadoPor: textoCortoSchema }).strict();
export const aprobacionEjecutarResponseSchema = z.object({ movimiento: movimientoSchema, recibo: reciboSchema }).strict();
export const reciboOrdenSchema = z.object({
  id: z.string().uuid(),
  creadoEn: fechaIsoSchema,
  instruccion: ordenarRequestSchema.shape.instruccion,
  resultado: ordenarResponseSchema,
}).strict();
export type ReciboOrden = z.infer<typeof reciboOrdenSchema>;
export const recibosResponseSchema = z.object({
  recibos: z.array(reciboSchema),
  ordenes: z.array(reciboOrdenSchema).default([]),
}).strict();
