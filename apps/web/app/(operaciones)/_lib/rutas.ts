import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { ErrorOperativo } from "@belo/agentes/orquestar";
import { COOKIE_SESION_IA } from "@belo/agentes/ia";
import type { DatosOperativos } from "@belo/agentes/calculos";
import { apiErrorSchema } from "@/lib/contrato/schemas";
import { cargarDatosOperativos } from "./datos";

function errorJson(estado: number, code: string, error: string) {
  return NextResponse.json(apiErrorSchema.parse({ code, error }), { status: estado });
}

export async function procesarSolicitud<E, S>(
  request: NextRequest,
  entrada: z.ZodType<E>,
  salida: z.ZodType<S>,
  atender: (entrada: E, datos: DatosOperativos, sesion: string) => Promise<S>,
) {
  const cuerpo = entrada.safeParse(await request.json().catch(() => null));
  if (!cuerpo.success) return errorJson(400, "REQUEST_INVALIDO", "Revisá los datos de la solicitud.");
  const cookie = z.string().uuid().safeParse(request.cookies.get(COOKIE_SESION_IA)?.value);
  const sesion = cookie.success ? cookie.data : randomUUID();
  try {
    const resultado = await atender(cuerpo.data, await cargarDatosOperativos(), sesion);
    const respuesta = NextResponse.json(salida.parse(resultado), {
      headers: { "Cache-Control": "private, no-store" },
    });
    if (!cookie.success)
      respuesta.cookies.set(COOKIE_SESION_IA, sesion, {
        httpOnly: true,
        sameSite: "lax",
        secure: request.nextUrl.protocol === "https:",
        path: "/",
        maxAge: 86_400,
      });
    return respuesta;
  } catch (error) {
    if (error instanceof ErrorOperativo) return errorJson(error.estado, error.codigo, error.message);
    return errorJson(500, "RESPUESTA_INVALIDA", "No se pudo preparar la respuesta.");
  }
}
