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
    const borrado = await supabase.from("reglas").delete().not("id", "is", null);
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
