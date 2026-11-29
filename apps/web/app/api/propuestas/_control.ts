import "server-only";

import { datosSeed } from "@belo/agentes/fixtures";
import { randomUUID } from "node:crypto";

import { evaluar } from "@belo/motor";
import { BeloError, modoBelo } from "@belo/belo";

import { adapterBelo } from "@/app/api/aprobaciones/_flow";
import { estadoControlDemo } from "@/app/api/aprobaciones/_state";
import { leerPausa, leerReglasOperativas } from "@/app/(onboarding)/_lib/almacen-reglas";
import { mockMovimientos90Dias } from "@/lib/contrato/mocks";
import {
  apiErrorSchema,
  decisionSchema,
  movimientoSchema,
  propuestaSchema,
  reciboSchema,
  resultadoEvaluacionSchema,
} from "@/lib/contrato/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  CotizacionOperacion,
  Decision,
  EstadoPropuesta,
  Movimiento,
  Propuesta,
  Recibo,
  Regla,
  ResultadoEvaluacion,
} from "@/lib/contrato/types";

export type Fuente = "memoria" | "supabase";

export interface RegistroControl<T> {
  dato: T;
  fuente: Fuente;
}

const transiciones: Record<EstadoPropuesta, EstadoPropuesta[]> = {
  borrador: ["pendiente_evaluacion"],
  pendiente_evaluacion: ["bloqueada", "requiere_revision", "apta_para_cotizar"],
  bloqueada: [],
  requiere_revision: ["apta_para_cotizar", "bloqueada", "cancelada"],
  apta_para_cotizar: ["cotizada", "requiere_revision", "bloqueada"],
  cotizada: ["aprobada_externamente", "rechazada", "expirada", "ejecutada"],
  aprobada_externamente: ["ejecutada", "bloqueada", "expirada"],
  rechazada: [],
  // Renovar una cotización no reutiliza el token vencido: vuelve a evaluar la
  // misma propuesta y crea una cotización completamente nueva.
  expirada: ["pendiente_evaluacion"],
  ejecutada: [],
  cancelada: [],
};

const ID_PROPUESTA_DEMO_INICIAL = "00000000-0000-4000-8000-000000000104";
const CLAVE_PROPUESTA_DEMO_ACTIVA = "propuesta-demo-activa";

function esUuid(valor: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(valor);
}

function clienteSupabase() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  return createSupabaseServerClient();
}

function numero(valor: unknown) {
  const resultado = typeof valor === "number" ? valor : Number(valor);
  if (!Number.isFinite(resultado)) throw new Error("Supabase devolvió un monto inválido.");
  return resultado;
}

function propuestaDesdeFila(fila: Record<string, unknown>): Propuesta {
  return propuestaSchema.parse({
    id: fila.id,
    tipo: fila.tipo,
    destino: fila.destino,
    monto: numero(fila.monto),
    moneda: fila.moneda,
    motivo: fila.motivo,
    agente: fila.agente,
    creadaEn: fila.creada_en,
    estado: fila.estado,
    metadata: fila.metadata ?? undefined,
  });
}

function decisionDesdeFila(fila: Record<string, unknown>): Decision {
  return decisionSchema.parse({
    id: fila.id,
    propuestaId: fila.propuesta_id,
    decision: fila.decision,
    reglasAplicadas: fila.reglas_aplicadas,
    explicacion: fila.explicacion,
    aprobadaPor: fila.aprobada_por,
    creadaEn: fila.creada_en,
    reevaluacion: fila.reevaluacion,
  });
}

function reciboDesdeFila(fila: Record<string, unknown>): Recibo {
  return reciboSchema.parse({
    id: fila.id,
    propuestaId: fila.propuesta_id,
    decisionId: fila.decision_id,
    texto: fila.texto,
    estado: fila.estado,
    monto: numero(fila.monto),
    moneda: fila.moneda,
    reglasAplicadas: fila.reglas_aplicadas,
    aprobadoPor: fila.aprobado_por,
    creadoEn: fila.creado_en,
  });
}

function filaPropuesta(propuesta: Propuesta) {
  return {
    tipo: propuesta.tipo,
    destino: propuesta.destino,
    monto: propuesta.monto,
    moneda: propuesta.moneda,
    motivo: propuesta.motivo,
    agente: propuesta.agente,
    creada_en: propuesta.creadaEn,
    estado: propuesta.estado,
    metadata: propuesta.metadata ?? null,
  };
}

export function respuestaError(error: string, status: number, code?: string) {
  return Response.json(apiErrorSchema.parse({ error, code }), { status });
}

/**
 * Slice 3 entrega borradores validados por el contrato. Cuando Supabase está
 * disponible los promovemos a la fuente persistente; la memoria conserva el
 * camino de demo si el entorno no tiene base o la escritura falla.
 */
export async function registrarPropuestaOperativa(propuesta: Propuesta) {
  const supabase = clienteSupabase();
  const previa = estadoControlDemo().propuestas.get(propuesta.id);
  if (!supabase && previa && previa.estado !== "borrador" && previa.estado !== "pendiente_evaluacion") return previa;
  // La migración usa UUID. Los fixtures históricos tienen ids legibles, por lo
  // que asignamos un id opaco sólo al cruzar la frontera de persistencia.
  const candidata = supabase && !esUuid(propuesta.id) ? { ...propuesta, id: randomUUID() } : propuesta;

  if (supabase) {
    try {
      const { error } = await supabase
        .from("propuestas")
        .upsert({ id: candidata.id, ...filaPropuesta(candidata), updated_at: new Date().toISOString() }, { onConflict: "id" });
      if (!error) return candidata;
      console.warn("[propuestas] No se pudo persistir la propuesta operativa; uso memoria:", error.message);
    } catch (error) {
      console.warn("[propuestas] Supabase no disponible; uso memoria:", error instanceof Error ? error.message : error);
    }
  }

  estadoControlDemo().propuestas.set(candidata.id, candidata);
  return candidata;
}

/**
 * La propuesta principal conserva un id UUID estable en Supabase para que el
 * inicio refleje su último estado real. Si la base no responde, se sigue usando
 * el fixture que vive en memoria para que la demo no se corte.
 */
export async function cargarPropuestaDemo(propuestaBase: Propuesta) {
  const activa = estadoControlDemo().propuestas.get(CLAVE_PROPUESTA_DEMO_ACTIVA);
  if (activa) {
    // El puntero de la demo sólo recuerda qué propuesta mostrar. Las
    // transiciones viven en su registro (Supabase o memoria), por lo que no
    // podemos devolver este snapshot: después de ejecutar podía seguir
    // aparentando estar pendiente y ocultar el botón para crear otra demo.
    try {
      const actual = await cargarPropuesta(activa.id);
      if (actual) {
        estadoControlDemo().propuestas.set(CLAVE_PROPUESTA_DEMO_ACTIVA, actual.dato);
        return actual.dato;
      }
    } catch (error) {
      console.warn("[propuestas] No se pudo actualizar la propuesta demo activa; uso el último snapshot:", error instanceof Error ? error.message : error);
    }
    return activa;
  }
  const supabase = clienteSupabase();
  if (supabase) {
    try {
      // En Vercel la memoria no sobrevive entre pedidos: la última propuesta
      // tocada se busca en Supabase para no volver a mostrar la inicial.
      const { data: ultima } = await supabase.from("propuestas").select("*").eq("tipo", propuestaBase.tipo).order("updated_at", { ascending: false }).limit(1).maybeSingle();
      if (ultima) {
        const propuesta = propuestaDesdeFila(ultima);
        estadoControlDemo().propuestas.set(CLAVE_PROPUESTA_DEMO_ACTIVA, propuesta);
        return propuesta;
      }
      const existente = await cargarPropuesta(ID_PROPUESTA_DEMO_INICIAL);
      if (existente) return existente.dato;
      const propuesta = { ...propuestaBase, id: ID_PROPUESTA_DEMO_INICIAL, estado: "pendiente_evaluacion" as const };
      const { error } = await supabase
        .from("propuestas")
        .upsert({ id: propuesta.id, ...filaPropuesta(propuesta), updated_at: new Date().toISOString() }, { onConflict: "id" });
      if (!error) return propuesta;
      console.warn("[propuestas] No se pudo preparar la propuesta demo; uso memoria:", error.message);
    } catch (error) {
      console.warn("[propuestas] No se pudo leer la propuesta demo; uso memoria:", error instanceof Error ? error.message : error);
    }
  }
  return estadoControlDemo().propuestas.get(propuestaBase.id) ?? propuestaBase;
}

export async function crearNuevaPropuestaDemo(propuestaBase: Propuesta) {
  const propuesta = await registrarPropuestaOperativa({
    ...propuestaBase,
    id: randomUUID(),
    creadaEn: new Date().toISOString(),
    estado: "pendiente_evaluacion",
  });
  estadoControlDemo().propuestas.set(CLAVE_PROPUESTA_DEMO_ACTIVA, propuesta);
  return propuesta;
}

export async function cargarPropuesta(id: string): Promise<RegistroControl<Propuesta> | null> {
  const memoria = estadoControlDemo().propuestas.get(id);
  if (memoria) return { dato: memoria, fuente: "memoria" };

  const supabase = clienteSupabase();
  if (!supabase || !esUuid(id)) return null;

  const { data, error } = await supabase.from("propuestas").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`No se pudo cargar la propuesta: ${error.message}`);
  return data ? { dato: propuestaDesdeFila(data), fuente: "supabase" } : null;
}

export async function cargarPropuestaCotizada(cotizacion: CotizacionOperacion) {
  const propuesta = await cargarPropuesta(cotizacion.propuestaId);
  const actual = propuesta?.dato.metadata?.cotizacionId;
  if (actual && actual !== cotizacion.id) {
    throw new BeloError("COTIZACION_EXPIRADA", "Esta cotización fue reemplazada. Abrí la actual desde el inicio.", 409);
  }
  return propuesta;
}

export async function guardarPropuesta(registro: RegistroControl<Propuesta>) {
  if (registro.fuente === "memoria") {
    estadoControlDemo().propuestas.set(registro.dato.id, registro.dato);
    return registro.dato;
  }

  const supabase = clienteSupabase();
  if (!supabase) throw new Error("Supabase no está configurado para guardar la propuesta.");
  const { data, error } = await supabase
    .from("propuestas")
    .update({ ...filaPropuesta(registro.dato), updated_at: new Date().toISOString() })
    .eq("id", registro.dato.id)
    .select("*")
    .single();
  if (error) throw new Error(`No se pudo actualizar la propuesta: ${error.message}`);
  return propuestaDesdeFila(data);
}

export async function transicionarPropuesta(
  registro: RegistroControl<Propuesta>,
  siguiente: EstadoPropuesta,
  cotizacionId?: string,
) {
  if (registro.dato.estado === siguiente) return registro;
  if (!transiciones[registro.dato.estado].includes(siguiente)) {
    throw new Error(`Transición inválida: ${registro.dato.estado} → ${siguiente}.`);
  }
  const dato = { ...registro.dato, estado: siguiente };
  if (cotizacionId) dato.metadata = { ...dato.metadata, cotizacionId };
  const propuesta = await guardarPropuesta({ ...registro, dato });
  if (siguiente === "cotizada" && modoBelo() === "mock") {
    estadoControlDemo().propuestas.set(CLAVE_PROPUESTA_DEMO_ACTIVA, propuesta);
  }
  return { ...registro, dato: propuesta };
}

export async function reabrirPropuestaExpirada(registro: RegistroControl<Propuesta>) {
  if (registro.dato.estado !== "expirada") return registro;
  return transicionarPropuesta(registro, "pendiente_evaluacion");
}

export async function cargarHistorial(): Promise<Movimiento[]> {
  const supabase = clienteSupabase();
  if (!supabase) return mockMovimientos90Dias;
  const { data, error } = await supabase.from("movimientos").select("*").order("fecha", { ascending: false }).limit(100);
  if (error || !data?.length) return mockMovimientos90Dias;
  return data.map((fila) =>
    movimientoSchema.parse({
      id: fila.id,
      fecha: fila.fecha,
      tipo: fila.tipo,
      destino: fila.destino,
      comercioNormalizado: fila.comercio_normalizado,
      monto: numero(fila.monto),
      moneda: fila.moneda,
      direccion: fila.direccion,
      categoria: fila.categoria,
      esSuscripcion: fila.es_suscripcion ?? undefined,
      propuestaId: fila.propuesta_id ?? undefined,
    }),
  );
}

async function cargarContextoEvaluacion(request: Request) {
  try {
    const adapter = await adapterBelo(request);
    // En modo simulado el historial termina en el corte fijo del seed (ver _lib/datos.ts).
    const hasta = process.env.BELO_MODE === "real" ? new Date() : new Date(datosSeed.al);
    const desde = new Date(hasta.getTime() - 120 * 24 * 60 * 60 * 1000);
    const [saldos, historial] = await Promise.all([
      adapter.saldos(),
      adapter.movimientos(desde.toISOString(), hasta.toISOString()),
    ]);
    return { saldos, historial };
  } catch {
    // Mantiene la demo disponible si el MCP real está desconectado o no hay red.
    return { saldos: undefined, historial: await cargarHistorial() };
  }
}

export const EXPLICACION_PAUSA = "No lo hice: pausaste a tu agente con el botón de pánico. No muevo plata hasta que lo reactives.";

async function evaluarConMotor(request: Request, propuesta: Propuesta, reglas: Regla[]) {
  // El botón de pánico va antes que cualquier regla: con el agente pausado, todo es "No pago".
  const pausa = await leerPausa();
  if (pausa.pausado) {
    return resultadoEvaluacionSchema.parse({
      decision: "bloquear",
      reglasAplicadas: ["sistema-agente-pausado"],
      explicacion: EXPLICACION_PAUSA,
      evaluadoEn: new Date().toISOString(),
    });
  }
  try {
    const { saldos, historial } = await cargarContextoEvaluacion(request);
    return resultadoEvaluacionSchema.parse(evaluar(propuesta, reglas, historial, { ahora: new Date(), saldos }));
  } catch {
    // Si el adapter no puede devolver contexto, el motor sigue siendo el mismo;
    // solo cambia el historial de respaldo de la demo.
    return resultadoEvaluacionSchema.parse(evaluar(propuesta, reglas, mockMovimientos90Dias, { ahora: new Date() }));
  }
}

export async function evaluarYGuardar(
  request: Request,
  registro: RegistroControl<Propuesta>,
  reevaluacion: boolean,
) {
  let propuesta = registro;
  if (propuesta.dato.estado === "borrador") {
    propuesta = await transicionarPropuesta(propuesta, "pendiente_evaluacion");
  }

  const decisionExistente = await cargarDecision(propuesta.dato.id);
  const revisable = ["pendiente_evaluacion", "requiere_revision", "apta_para_cotizar"].includes(propuesta.dato.estado);
  const soloLectura = !reevaluacion && decisionExistente && !revisable;
  if (soloLectura) {
    return {
      propuesta,
      resultado: {
        decision: decisionExistente.decision,
        reglasAplicadas: decisionExistente.reglasAplicadas,
        explicacion: decisionExistente.explicacion,
        evaluadoEn: decisionExistente.creadaEn,
      } satisfies ResultadoEvaluacion,
      decision: decisionExistente,
    };
  }

  const reglas = await leerReglasOperativas();
  const resultado = await evaluarConMotor(request, propuesta.dato, reglas);
  const decision: Decision = {
    id: randomUUID(),
    propuestaId: propuesta.dato.id,
    decision: resultado.decision,
    reglasAplicadas: resultado.reglasAplicadas,
    explicacion: resultado.explicacion,
    aprobadaPor: null,
    creadaEn: new Date().toISOString(),
    reevaluacion,
  };

  const decisionGuardada = await guardarDecision(propuesta.fuente, decision);
  const siguiente = resultado.decision === "bloquear"
    ? "bloqueada"
    : resultado.decision === "preguntar"
      ? "requiere_revision"
      : "apta_para_cotizar";
  const conservaEstadoFinal = reevaluacion && ["cotizada", "aprobada_externamente"].includes(propuesta.dato.estado);
  if (!conservaEstadoFinal) {
    propuesta = await transicionarPropuesta(propuesta, siguiente);
  }

  return { propuesta, resultado, decision: decisionGuardada };
}

async function guardarDecision(fuente: Fuente, decision: Decision) {
  if (fuente === "memoria") {
    estadoControlDemo().decisiones.set(decision.propuestaId, decision);
    return decision;
  }
  const supabase = clienteSupabase();
  if (!supabase) throw new Error("Supabase no está configurado para guardar la decisión.");
  const { data, error } = await supabase
    .from("decisiones")
    .insert({
      propuesta_id: decision.propuestaId,
      decision: decision.decision,
      reglas_aplicadas: decision.reglasAplicadas,
      explicacion: decision.explicacion,
      aprobada_por: decision.aprobadaPor,
      creada_en: decision.creadaEn,
      reevaluacion: decision.reevaluacion,
    })
    .select("*")
    .single();
  if (error) throw new Error(`No se pudo guardar la decisión: ${error.message}`);
  return decisionDesdeFila(data);
}

export async function actualizarAprobador(decision: Decision, fuente: Fuente, aprobadaPor: string) {
  const actualizada = { ...decision, aprobadaPor };
  if (fuente === "memoria") {
    estadoControlDemo().decisiones.set(decision.propuestaId, actualizada);
    return actualizada;
  }
  const supabase = clienteSupabase();
  if (!supabase) throw new Error("Supabase no está configurado para actualizar la decisión.");
  const { data, error } = await supabase
    .from("decisiones")
    .update({ aprobada_por: aprobadaPor })
    .eq("id", decision.id)
    .select("*")
    .single();
  if (error) throw new Error(`No se pudo registrar la aprobación: ${error.message}`);
  return decisionDesdeFila(data);
}

function nombreReglas(ids: string[]) {
  if (!ids.length) return "Sin regla adicional";
  const conocidas: Record<string, string> = {
    "00000000-0000-4000-8000-000000000001": "Límite por pago",
    "00000000-0000-4000-8000-000000000002": "Tope diario por destinatario",
    "00000000-0000-4000-8000-000000000003": "Destinatario nuevo",
    "00000000-0000-4000-8000-000000000004": "Subida de suscripción",
    "00000000-0000-4000-8000-000000000005": "Tope de suscripciones",
    "00000000-0000-4000-8000-000000000006": "Colchón mínimo",
    "00000000-0000-4000-8000-000000000007": "Inversión autorizada",
  };
  return ids.map((id) => conocidas[id] ?? id.replace(/^regla[-_]?/i, "").replaceAll("_", " ").replaceAll("-", " ")).join(", ");
}

export function crearReciboDeterminista(
  propuesta: Propuesta,
  decision: Decision,
  estado: Recibo["estado"],
  aprobadaPor: string | null,
) {
  const accion = {
    ejecutado: "Operación ejecutada",
    bloqueado: "Operación bloqueada",
    rechazado: "Operación rechazada",
    expirado: "Cotización expirada",
  }[estado];
  const aprobador = aprobadaPor ? ` Aprobó: ${aprobadaPor}.` : "";
  return {
    id: randomUUID(),
    propuestaId: propuesta.id,
    decisionId: decision.id,
    texto: `${accion}: ${propuesta.monto} ${propuesta.moneda} a ${propuesta.destino}. Motivo: ${decision.explicacion}. Regla aplicada: ${nombreReglas(decision.reglasAplicadas)}.${aprobador}`,
    estado,
    monto: propuesta.monto,
    moneda: propuesta.moneda,
    reglasAplicadas: decision.reglasAplicadas,
    aprobadoPor: aprobadaPor,
    creadoEn: new Date().toISOString(),
  } satisfies Recibo;
}

export async function guardarRecibo(fuente: Fuente, recibo: Recibo) {
  if (fuente === "memoria") {
    estadoControlDemo().recibos.set(recibo.id, recibo);
    return recibo;
  }
  const supabase = clienteSupabase();
  if (!supabase) throw new Error("Supabase no está configurado para guardar el recibo.");
  const { data, error } = await supabase
    .from("recibos")
    .insert({
      propuesta_id: recibo.propuestaId,
      decision_id: recibo.decisionId,
      texto: recibo.texto,
      estado: recibo.estado,
      monto: recibo.monto,
      moneda: recibo.moneda,
      reglas_aplicadas: recibo.reglasAplicadas,
      aprobado_por: recibo.aprobadoPor,
      creado_en: recibo.creadoEn,
    })
    .select("*")
    .single();
  if (error) throw new Error(`No se pudo guardar el recibo: ${error.message}`);
  return reciboDesdeFila(data);
}

export async function guardarReciboSiNoExiste(fuente: Fuente, recibo: Recibo) {
  const existente = (await listarRecibos()).find(
    (item) => item.propuestaId === recibo.propuestaId && item.estado === recibo.estado,
  );
  return existente ?? guardarRecibo(fuente, recibo);
}

export async function cargarDecision(propuestaId: string): Promise<Decision | null> {
  const enMemoria = estadoControlDemo().decisiones.get(propuestaId);
  if (enMemoria) return enMemoria;
  const supabase = clienteSupabase();
  if (!supabase || !esUuid(propuestaId)) return null;
  const { data, error } = await supabase
    .from("decisiones")
    .select("*")
    .eq("propuesta_id", propuestaId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`No se pudo cargar la decisión: ${error.message}`);
  return data ? decisionDesdeFila(data) : null;
}

export async function listarRecibos() {
  const enMemoria = [...estadoControlDemo().recibos.values()];
  const supabase = clienteSupabase();
  if (!supabase) return enMemoria.sort((a, b) => b.creadoEn.localeCompare(a.creadoEn));
  try {
    const { data, error } = await supabase.from("recibos").select("*").order("creado_en", { ascending: false });
    if (error) throw error;
    const porId = new Map(enMemoria.map((recibo) => [recibo.id, recibo]));
    for (const fila of data ?? []) {
      const recibo = reciboDesdeFila(fila);
      porId.set(recibo.id, recibo);
    }
    return [...porId.values()].sort((a, b) => b.creadoEn.localeCompare(a.creadoEn));
  } catch (error) {
    console.warn("[recibos] Supabase no disponible; uso memoria:", error instanceof Error ? error.message : error);
    return enMemoria.sort((a, b) => b.creadoEn.localeCompare(a.creadoEn));
  }
}

export async function cargarRecibo(id: string) {
  const enMemoria = estadoControlDemo().recibos.get(id);
  if (enMemoria) return enMemoria;
  const supabase = clienteSupabase();
  if (!supabase || !esUuid(id)) return null;
  const { data, error } = await supabase.from("recibos").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`No se pudo cargar el recibo: ${error.message}`);
  return data ? reciboDesdeFila(data) : null;
}
