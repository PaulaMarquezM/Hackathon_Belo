# Contrato de Datos — AgenticAIX4Belo

> **Esta es la fuente de verdad compartida.** Ningún slice crea versiones locales de Propuesta, Regla, ResultadoEvaluacion, Movimiento, Decision, Recibo o una respuesta MCP. Si hace falta un campo, se propone aquí, se acuerda en el chat y recién después lo agrega Slice 4 a los archivos compartidos.

Este contrato permite que las cuatro personas construyan en paralelo. Cada slice programa contra estos tipos, endpoints y mocks, nunca contra la implementación interna de otro.

Ver también: [ARQUITECTURA.md](ARQUITECTURA.md) para propiedad de carpetas, [WORKFLOW_EQUIPO.md](WORKFLOW_EQUIPO.md) para congelamiento, ramas y merges, y [MCP_BELO.md](MCP_BELO.md) para el MCP real de Belo.

> **Cambio v2 (MCP real de Belo):** las secciones 4, 5, 6, 7 y 8 incluyen los ajustes para usar el MCP real. Slice 4 los aplica en types.ts, schemas.ts y mocks.ts en un commit propio y avisa en el chat. El resto del contrato no cambia.

---

## 0. Convención de archivos reales

Slice 4 crea estos archivos en los primeros 60 minutos y los commitea a main. El contrato queda congelado después de la revisión inicial; un cambio posterior requiere avisar y un commit específico que actualice tipos, schemas y mocks juntos.

~~~text
apps/web/lib/contrato/
  types.ts       // tipos e interfaces TypeScript de este documento
  schemas.ts     // schemas Zod espejo para request, response y salida IA
  mocks.ts       // fixtures completos que todos pueden consumir desde hora 1

supabase/migrations/
  0001_belo_demo.sql  // cinco tablas y RLS
~~~

Los paquetes de dominio pueden importar los tipos desde el alias compartido. Ningún paquete importa un Route Handler de Next.js para reutilizar tipos.

## 1. Tipos base y propuesta

~~~typescript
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
  creadaEn: string;              // ISO 8601
  estado: EstadoPropuesta;
  metadata?: {
    monedaDestino?: Moneda;
    tasaReferenciaAnual?: number;
    porcentajeImpuestos?: number;
    gastoFijo?: number;
    colchonObjetivo?: number;
    movimientoOrigenId?: string;
    cotizacionId?: string; // cotización asignada por el servidor al pasar a cotizada
    comercio?: string;
  };
}

export type DecisionMotor = "permitir" | "preguntar" | "bloquear";

export interface ResultadoEvaluacion {
  decision: DecisionMotor;
  reglasAplicadas: string[];     // ids, no textos libres
  explicacion: string;           // frase corta, números recibidos del motor
  evaluadoEn: string;
}
~~~

**Dueño de escritura de Propuesta:** Slice 3 crea borrador o pendiente_evaluacion desde orquestar(). Slice 4 es el único que puede moverla por estados de aprobación, cotización, rechazo, vencimiento o ejecución. Slice 1 y Slice 2 nunca escriben propuestas.

## 2. Catálogo cerrado de reglas

No se aceptan reglas de texto libre. La IA de Slice 2 solo puede emitir uno de los siete variants siguientes y el schema discriminado debe rechazarlas si contienen tipo, campo o moneda no permitidos.

~~~typescript
export interface ReglaBase {
  id: string;
  activa: boolean;
  origenDilemaId: string;
  creadaEn: string;
}

export interface ReglaMaxPorPago extends ReglaBase {
  tipo: "max_por_pago";
  parametros: { monto: number; moneda: Moneda };
}

export interface ReglaMaxDiarioDestinatario extends ReglaBase {
  tipo: "max_diario_destinatario";
  parametros: { monto: number; moneda: Moneda; destino: string };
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
  parametros: {
    productos: Moneda[];
    topeVolatiles: number;
  };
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
  opciones: Array<{
    id: string;
    etiqueta: string;
    efectoEsperado: string;
  }>;
}

export interface RespuestaDilema {
  dilemaId: string;
  opcionId: string;
}

export interface BorradorReglas {
  reglas: Regla[];
  explicaciones: Array<{
    reglaId: string;
    dilemaId: string;
    texto: string;
  }>;
}
~~~

**Dueño de escritura de Regla:** Slice 2 crea borradores y confirma reglas activas. Slice 1 las recibe como entrada del motor pero jamás las modifica. Slice 4 las persiste por el endpoint de Slice 2; no interpreta su significado.

## 3. Movimientos, saldos, detecciones y simulador

~~~typescript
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
  fecha: string;                 // ISO 8601
  tipo: TipoMovimiento;
  destino: string;
  comercioNormalizado: string;
  monto: number;                 // siempre positivo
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
~~~

**Dueño de escritura de Movimiento:** Slice 1 mantiene seed.json y la capa de repositorio del Belo Mock. En modo mock, el único camino que agrega un movimiento de salida después del seed es transaction.approve del Mock. En modo real, los movimientos los crea Belo al ejecutar; el adapter solo los lee y no se copian a Supabase. Slice 3 puede leer y resumir; Slice 4 puede desencadenar el adapter, pero no escribir directamente en movimientos.

## 4. Decisión, cotización temporal y recibo

~~~typescript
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

export type EstadoCotizacion =
  | "pendiente"
  | "confirmada"
  | "rechazada"
  | "expirada"
  | "ejecutada";

export interface CotizacionOperacion {
  id: string;
  propuestaId: string;
  destino: string;
  monto: number;
  moneda: Moneda;
  comision: number;
  estado: EstadoCotizacion;
  approvalUrl: string;      // real: link de Belo si lo devuelve, o /aprobar/[id] · mock: /aprobar/[token]
  expiraEn: string;
  creadaEn: string;
  origen: "belo" | "mock"; // v2: de qué adapter salió
  idExterno: string | null; // v2: id de la cotización en Belo; null en mock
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
~~~

**Dueño de escritura de Decision, CotizacionOperacion y Recibo:** Slice 4. El motor devuelve un objeto sin efectos; Slice 4 lo persiste como Decision. El adapter de Belo (real o mock) mantiene la cotización temporal y la expone a Slice 4; en modo real, el estado lo determina Belo. La creación del Recibo usa números y estados del motor/mock, no una cifra inventada por IA.

## 5. Operaciones de dominio del adapter de Belo

> **v2:** estos nombres (auth.sign_in, account.balances, …) ya no son herramientas MCP públicas: son las **operaciones de dominio** que expone `BeloAdapter` en packages/belo. El adapter real las traduce a las herramientas reales del MCP de Belo (inventario en [MCP_BELO.md §7](MCP_BELO.md)); el adapter mock las implementa con el seed. Exponer el mock por POST /api/mcp queda como P1.
>
> Diferencias en modo real: auth.sign_in es el OAuth de Belo; account.yields sale de `yield.rate` de `belo_get_balances` (en mock, del seed); card.manage solo existe en mock; transaction.approve **no se llama**, porque Belo ejecuta cuando la persona aprueba en la app de Belo, y en su lugar se usa `estadoCotizacion`.

~~~typescript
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

// v2: transferencias (destino belotag, mail, CVU, CBU, alias o dirección cripto)
export interface CotizarTransferenciaRequest {
  destino: string;
  monto: number;
  moneda: Moneda;
  propuestaId: string;
}

// v2: estado de la conexión con Belo para la UI
export interface BeloEstadoResponse {
  modo: "real" | "mock";
  conectado: boolean;
}

export interface TransactionApproveRequest {   // solo modo mock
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
    | "BELO_NO_CONECTADO"        // v2: falta OAuth o venció el token
    | "BELO_SIN_PERMISO"         // v2: no se tildó el permiso de operar
    | "BELO_RATE_LIMIT"          // v2: 429 de Belo
    | "MONTO_SUPERA_TOPE_REAL";  // v2: supera BELO_MONTO_MAX_REAL
  message: string;
}
~~~

Regla para approvalUrl: exchange.fx (y card.manage en mock) retornan siempre una cotización para una propuesta monetaria válida. Las transferencias usan `cotizarTransferencia` del adapter. Toda CotizacionOperacion vence a los 15 minutos y no se reutiliza; en modo real, Belo puede actualizar la cotización dentro de ese plazo, y si cambia el monto se reevalúa antes de mostrar el link.

## 6. Persistencia: las cinco tablas

| Tabla | Campos principales | Quién escribe | Quién lee |
|---|---|---|---|
| movimientos | id, fecha, destino, monto, moneda, categoría, tipo, dirección | Slice 1 a través del Belo Mock (solo seed; los movimientos reales no se persisten) | Todos por endpoints/servicios de lectura |
| reglas | id, tipo, parametros JSON, activa, origen_dilema | Slice 2 tras confirmación | Motor, simulador, agentes y Slice 4 |
| propuestas | id, agente, tipo, destino, monto, moneda, motivo, estado, metadata | Slice 3 crea; Slice 4 transiciona | Todos según flujo |
| decisiones | id, propuesta_id, decisión, reglas_aplicadas, aprobado_por, reevaluacion | Slice 4 | UI, recibos y demo |
| recibos | id, propuesta_id, texto, fecha, estado, monto, moneda | Slice 4 | UI e historial |

CotizacionOperacion no requiere tabla P0. El adapter puede mantenerla en almacenamiento de proceso o en metadata de propuesta. Si el equipo decide persistirla para el deploy, añade campos JSON a propuestas antes de crear una tabla nueva.

## 7. Contrato de API de Next.js

Todas las rutas devuelven JSON. Los errores usan el formato uniforme { error, code? } y código HTTP no exitoso. Cada Route Handler valida request y response con schemas.ts.

| Método | Ruta | Dueño | Entrada | Respuesta |
|---|---|---|---|---|
| GET | /api/belo/conectar | Slice 1 | — | Redirección al login OAuth de Belo |
| GET | /api/belo/oauth/callback | Slice 1 | code, state (OAuth) | Redirección a la app con la sesión de Belo guardada en servidor |
| GET | /api/belo/estado | Slice 1 | — | BeloEstadoResponse |
| POST | /api/mcp | Slice 1 (P1) | Mensaje MCP JSON-RPC | Expone el Belo Mock como servidor MCP; no lo usa la demo |
| POST | /api/motor/evaluar | Slice 1 | { propuesta, reglas, historial } | ResultadoEvaluacion |
| POST | /api/motor/simular | Slice 1 | { reglas } | ResultadoSimulacion |
| GET | /api/onboarding/dilemas | Slice 2 | — | { dilemas: Dilema[] } |
| POST | /api/onboarding/reglas/proponer | Slice 2 | { respuestas: RespuestaDilema[] } | BorradorReglas (header `X-Origen-Borrador: ia \| determinista`) |
| POST | /api/reglas/confirmar | Slice 2 | { reglas: Regla[] } | { reglas: Regla[] } |
| GET | /api/reglas | Slice 2 | — | { reglas: Regla[] } |
| POST | /api/eventos | Slice 3 | { tipo: "ingreso" | "cobro", movimientoId } | { propuesta?: Propuesta, alerta?: AlertaSeguridad, respuesta?: string } |
| POST | /api/orquestar | Slice 3 | { mensaje?: string, evento?: { tipo: string, movimientoId: string } } | { agente: AgenteId, propuesta?: Propuesta, respuesta?: string } |
| GET | /api/resumen | Slice 3 | — | { saldos: Saldo[], gastoSemanal: number, suscripciones: number, alertas: AlertaSeguridad[] }. Con historial real inaccesible devuelve 401 (sesión), 403 (permiso) o 503 (lectura fallida). |
| POST | /api/chat | Slice 3 | { mensaje: string, preguntasAnteriores?: string[] } (hasta 6, en orden cronológico) | { respuesta: string, fuentes: string[] } |
| POST | /api/propuestas/:id/evaluar | Slice 4 | — | { propuesta: Propuesta, resultado: ResultadoEvaluacion, decision: Decision } |
| POST | /api/aprobaciones/:propuestaId/iniciar | Slice 4 | { aprobadoPor: string } | { cotizacion: CotizacionOperacion } |
| GET | /api/aprobaciones/:cotizacionId | Slice 4 | — | { cotizacion: CotizacionOperacion, propuesta: Propuesta, decision: Decision \| null } |
| POST | /api/aprobaciones/:cotizacionId/confirmar | Slice 4 | { accion: "confirmar" | "rechazar", aprobadoPor: string } | { cotizacion: CotizacionOperacion } — solo mock; en real la confirmación ocurre en Belo |
| POST | /api/aprobaciones/:cotizacionId/ejecutar | Slice 4 | { aprobadoPor: string } | { movimiento: Movimiento, recibo: Recibo } — en real no ejecuta: consulta el estado en Belo y emite el recibo al quedar ejecutada |
| GET | /api/recibos | Slice 4 | — | { recibos: Recibo[], ordenes: ReciboOrden[] } |
| GET | /api/recibos/:id | Slice 4 | — | Recibo |

Las órdenes escritas en `/ordenar` dejan un `ReciboOrden` con `id`, `creadoEn`, `instruccion` y `resultado`. El historial las identifica por una cookie privada del navegador. Cada registro describe una simulación. Supabase usa la tabla `recibos_ordenes` de la migración `0002_recibos_ordenes.sql`. La demo local usa archivos en el directorio temporal del servidor. Para un despliegue con varias instancias se requiere Supabase.

La ruta /aprobar/[token] no es un endpoint de API: es una página de Slice 4 que consume GET y POST de aprobaciones. En modo mock, approvalUrl apunta allí. En modo real, /aprobar/[cotizacionId] muestra la evidencia propia (regla, motivo, monto, comisión, vencimiento) y un botón que abre el approvalUrl de Belo; luego consulta GET /api/aprobaciones/:cotizacionId cada pocos segundos hasta un estado final.

## 8. Reglas de transición para impedir estados imposibles

```mermaid
stateDiagram-v2
    [*] --> borrador
    borrador --> pendiente_evaluacion
    pendiente_evaluacion --> bloqueada
    pendiente_evaluacion --> requiere_revision
    pendiente_evaluacion --> apta_para_cotizar
    requiere_revision --> cancelada
    requiere_revision --> apta_para_cotizar
    apta_para_cotizar --> cotizada
    cotizada --> expirada
    expirada --> pendiente_evaluacion: Pedir nueva cotización
    cotizada --> rechazada
    cotizada --> ejecutada: Confirmación en Belo (real)
    cotizada --> aprobada_externamente: Confirmación simulada (mock)
    aprobada_externamente --> ejecutada: Reevaluación favorable
    aprobada_externamente --> bloqueada: Reevaluación bloqueante
```

En modo real, confirmar en Belo ejecuta en el mismo paso: `cotizada → ejecutada | rechazada | expirada`. Por eso la reevaluación final ocurre antes de mostrar el link de Belo, no después de la confirmación.

- bloqueada genera recibo inmediatamente y nunca cotización.
- rechazada o expirada generan recibo sin ejecutar.
- Al pedir una nueva cotización, una propuesta expirada se reabre de forma controlada:
  `expirada → pendiente_evaluacion`; se vuelve a evaluar y se emite otro token. El
  recibo y el token vencidos permanecen como evidencia y nunca se reutilizan.
- ejecutar exige cotización confirmada, no vencida y una reevaluación final Permitir o Preguntar ya aceptada. En modo real, esa reevaluación es la previa al link.
- congelar_tarjeta se trata como acción sensible y pasa por cotización/aprobación en el mock. El MCP de Belo no expone tarjetas: en modo real queda como alerta y propuesta sin ejecución.

## 9. Estrategia de mocks para trabajar sin bloqueos

Cada owner publica fixtures completos en mocks.ts antes de construir su feature. Consumir una capacidad ajena significa usar el endpoint real cuando existe y caer al fixture cuando no; nunca detener una pantalla por esperar a otra rama.

~~~typescript
export const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS === "true";

export async function cargarResumenDemo() {
  if (USE_MOCKS) return mockResumen;
  const response = await fetch("/api/resumen");
  if (!response.ok) return mockResumen;
  return response.json() as Promise<ResumenFinanciero>;
}
~~~

Fixtures mínimos:

| Fixture | Dueño que lo crea | Consumidores |
|---|---|---|
| mockMovimientos90Dias, mockSaldos, mockReglas, mockResultadoSimulacion, mockCotizacion | Slice 1 | 2, 3 y 4 |
| mockDilemas, mockBorradorReglas | Slice 2 | 4 y pantalla de demo |
| mockResumen, mockPropuestaIngreso, mockAlertaDuplicado, mockRespuestaChat | Slice 3 | 1 y 4 |
| mockDecisionPregunta, mockRecibo, mockEstadoAprobacion | Slice 4 | todos para integración visual |

El fallback solo es aceptable para desarrollo y demo. Cuando un endpoint real de otro slice esté listo, se conserva el mock como prueba visual y plan de contingencia, no se cambia su shape.

## 10. Reglas de validación compartidas

- Montos son números finitos positivos con máximo razonable de demo; no se aceptan strings monetarios.
- Moneda pertenece al enum Moneda; no hay conversión implícita entre monedas.
- Fecha se serializa como ISO 8601.
- Zod aplica límites de texto a destino, motivo y explicacion para evitar prompts gigantes o recibos vacíos.
- Salidas de IA se convierten primero a objeto Zod. Si fallan, se usa fixture o se devuelve un error legible; nunca se persiste JSON no validado.
- El cliente no puede enviar una decisión de motor, reglasAplicadas, monto recalculado ni estado ejecutada como datos confiables. Esos campos se calculan en servidor.
