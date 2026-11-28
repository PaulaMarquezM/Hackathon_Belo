import "server-only";

import { reglaSchema } from "@/lib/contrato/schemas";
import type { Regla } from "@/lib/contrato/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Persistencia de reglas confirmadas. Usa la tabla `reglas` de Supabase cuando
 * hay credenciales; si no las hay o la tabla falla, guarda en memoria del
 * proceso para que la demo siga funcionando.
 */

let reglasEnMemoria: Regla[] = [];

function supabaseDisponible() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

type FilaRegla = { id: string; tipo: string; parametros: unknown; activa: boolean; origen_dilema_id: string; creada_en: string };

export async function leerReglas(): Promise<Regla[]> {
  if (!supabaseDisponible()) return reglasEnMemoria;
  try {
    const { data, error } = await createSupabaseServerClient()
      .from("reglas")
      .select("id, tipo, parametros, activa, origen_dilema_id, creada_en")
      .eq("activa", true);
    if (error) throw error;
    return (data as FilaRegla[]).flatMap((fila) => {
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
  } catch (error) {
    console.warn("[reglas] Supabase no disponible, uso memoria:", error instanceof Error ? error.message : error);
    return reglasEnMemoria;
  }
}

/** Reemplaza el conjunto activo completo: confirmar es "estas son mis reglas ahora". */
export async function guardarReglasActivas(reglas: Regla[]): Promise<Regla[]> {
  const activas = reglas.map((regla) => ({ ...regla, activa: true }) as Regla);
  reglasEnMemoria = activas;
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
