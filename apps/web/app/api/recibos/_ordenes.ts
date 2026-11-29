import "server-only";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { reciboOrdenSchema, type ReciboOrden } from "@/lib/contrato/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const COOKIE_HISTORIAL = "belo_historial_ordenes";

// La demo local conserva sus órdenes entre reinicios y separa cada checkout y navegador.
const proyecto = createHash("sha256").update(process.cwd()).digest("hex").slice(0, 16);
const carpetaDemo = join(tmpdir(), "belo-ordenes-" + proyecto);

export function leerIdHistorial(request: NextRequest) {
  const id = z.string().uuid().safeParse(request.cookies.get(COOKIE_HISTORIAL)?.value);
  return id.success ? id.data : undefined;
}

function baseConfigurada() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export async function guardarOrden(historial: string, recibo: ReciboOrden) {
  if (!baseConfigurada()) {
    const carpeta = join(carpetaDemo, historial);
    await mkdir(carpeta, { recursive: true, mode: 0o700 });
    const archivo = join(carpeta, recibo.id + ".json");
    await writeFile(archivo + ".tmp", JSON.stringify(recibo), { mode: 0o600, flag: "wx" });
    await rename(archivo + ".tmp", archivo);
    return;
  }
  const { error } = await createSupabaseServerClient().from("recibos_ordenes").insert({
    id: recibo.id, historial_id: historial, creado_en: recibo.creadoEn,
    instruccion: recibo.instruccion, resultado: recibo.resultado,
  });
  if (error) throw new Error("No se pudo guardar la orden en el historial.");
}

export async function listarOrdenes(historial: string | undefined): Promise<ReciboOrden[]> {
  if (!historial) return [];
  if (!baseConfigurada()) {
    const carpeta = join(carpetaDemo, historial);
    let archivos: string[];
    try {
      archivos = await readdir(carpeta);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
    return Promise.all(archivos.filter((nombre) => nombre.endsWith(".json")).map(async (nombre) =>
      reciboOrdenSchema.parse(JSON.parse(await readFile(join(carpeta, nombre), "utf8")))));
  }
  const { data, error } = await createSupabaseServerClient().from("recibos_ordenes")
    .select("id, creado_en, instruccion, resultado").eq("historial_id", historial).order("creado_en", { ascending: false });
  if (error) throw new Error("No se pudieron cargar las órdenes del agente.");
  return data.map(({ id, creado_en, instruccion, resultado }) =>
    reciboOrdenSchema.parse({ id, creadoEn: creado_en, instruccion, resultado }));
}
