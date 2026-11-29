import "server-only";

import { modoBelo, seedReglas, type ModoBelo } from "@belo/belo";
import { reglaSchema } from "@/lib/contrato/schemas";
import type { Regla } from "@/lib/contrato/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Persistencia de reglas confirmadas. Usa la tabla `reglas` de Supabase cuando
 * hay credenciales; si no las hay o la tabla falla, guarda en memoria del
 * proceso para que la demo siga funcionando.
 */

// Compartido por las rutas de Next del mismo proceso. Un array vacío también es una elección confirmada.
declare global {
  var __beloReglasPorModo: Partial<Record<ModoBelo, Regla[]>> | undefined;
}

function reglasEnMemoria() {
  return globalThis.__beloReglasPorModo ??= {};
}

function supabaseDisponible() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

type FilaRegla = { id: string; tipo: string; parametros: unknown; activa: boolean; origen_dilema_id: string; creada_en: string };

export async function leerReglas(iniciales: Regla[] = []): Promise<Regla[]> {
  const modo = modoBelo();
  const memoria = reglasEnMemoria();
  if (!supabaseDisponible()) return memoria[modo] ?? iniciales;
  try {
    const { data, error } = await createSupabaseServerClient()
      .from("reglas")
      .select("id, tipo, parametros, activa, origen_dilema_id, creada_en")
      .eq("activa", true);
    if (error) throw error;
    const reglas = (data as FilaRegla[]).flatMap((fila) => {
      const regla = reglaSchema.safeParse({
        id: fila.id,
        tipo: fila.tipo,
        parametros: fila.parametros,
        activa: fila.activa,
        origenDilemaId: fila.origen_dilema_id,
        creadaEn: new Date(fila.creada_en).toISOString(),
      });
      return regla.success ? [regla.data as Regla] : [];
    });
    memoria[modo] = reglas;
    return reglas;
  } catch (error) {
    console.warn("[reglas] Supabase no disponible, uso memoria:", error instanceof Error ? error.message : error);
    return memoria[modo] ?? iniciales;
  }
}

export function leerReglasOperativas(): Promise<Regla[]> {
  const demo = modoBelo() === "mock" && process.env.NEXT_PUBLIC_USE_MOCKS !== "false";
  return leerReglas(demo ? [...seedReglas] : []);
}

/** Reemplaza el conjunto activo completo: confirmar es "estas son mis reglas ahora". */
export async function guardarReglasActivas(reglas: Regla[]): Promise<Regla[]> {
  const activas = reglas.map((regla) => ({ ...regla, activa: true }) as Regla);
  reglasEnMemoria()[modoBelo()] = activas;
  if (!supabaseDisponible()) return activas;
  try {
    const supabase = createSupabaseServerClient();
    // La fila del botón de pánico no es una regla del usuario: guardar reglas no debe reactivar al agente.
    const borrado = await supabase.from("reglas").delete().neq("origen_dilema_id", ORIGEN_PAUSA);
    if (borrado.error) throw borrado.error;
    if (activas.length > 0) {
      const insercion = await supabase.from("reglas").insert(
        activas.map((regla) => ({
          id: regla.id,
          tipo: regla.tipo,
          parametros: regla.parametros,
          activa: true,
          origen_dilema_id: regla.origenDilemaId,
          creada_en: regla.creadaEn,
        })),
      );
      if (insercion.error) throw insercion.error;
    }
  } catch (error) {
    console.warn("[reglas] No se pudo guardar en Supabase, quedan en memoria:", error instanceof Error ? error.message : error);
  }
  return activas;
}

/**
 * Botón de pánico. Mientras el agente está pausado, el motor responde "No pago" a todo.
 *
 * Se guarda como una fila inactiva de `reglas` con `origen_dilema_id = "pausa-agente"`, para no
 * crear una tabla nueva en la demo: `leerReglas` solo lee filas activas, así que el motor nunca la
 * ve como regla, y guardar reglas no la borra. Si no hay Supabase, queda en memoria del proceso.
 */
export const ORIGEN_PAUSA = "pausa-agente";
const ID_PAUSA = "00000000-0000-4000-8000-0000000000ff";

export interface EstadoPausa {
  pausado: boolean;
  desde: string | null;
}

declare global {
  var __beloPausa: EstadoPausa | undefined;
}

export async function leerPausa(): Promise<EstadoPausa> {
  const memoria = globalThis.__beloPausa ?? { pausado: false, desde: null };
  if (!supabaseDisponible()) return memoria;
  try {
    const { data, error } = await createSupabaseServerClient()
      .from("reglas")
      .select("creada_en")
      .eq("origen_dilema_id", ORIGEN_PAUSA)
      .maybeSingle();
    if (error) throw error;
    const estado = { pausado: Boolean(data), desde: data ? new Date(data.creada_en as string).toISOString() : null };
    globalThis.__beloPausa = estado;
    return estado;
  } catch (error) {
    console.warn("[pausa] Supabase no disponible, uso memoria:", error instanceof Error ? error.message : error);
    return memoria;
  }
}

export async function guardarPausa(pausado: boolean): Promise<EstadoPausa> {
  const estado = { pausado, desde: pausado ? new Date().toISOString() : null };
  globalThis.__beloPausa = estado;
  if (!supabaseDisponible()) return estado;
  const supabase = createSupabaseServerClient();
  const borrado = await supabase.from("reglas").delete().eq("origen_dilema_id", ORIGEN_PAUSA);
  if (borrado.error) throw new Error(`No se pudo cambiar la pausa: ${borrado.error.message}`);
  if (pausado) {
    const insercion = await supabase.from("reglas").insert({
      id: ID_PAUSA,
      tipo: "saldo_minimo",
      parametros: { pausa: true },
      activa: false,
      origen_dilema_id: ORIGEN_PAUSA,
      creada_en: estado.desde,
    });
    if (insercion.error) throw new Error(`No se pudo pausar: ${insercion.error.message}`);
  }
  return estado;
}
