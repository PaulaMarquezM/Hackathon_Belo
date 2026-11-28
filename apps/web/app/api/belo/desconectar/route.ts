import { NextResponse } from "next/server";

import { modoBelo } from "@belo/belo";
import { desconectar } from "@belo/belo/real/servidor";

import { beloEstadoResponseSchema } from "@/lib/contrato/schemas";

export const dynamic = "force-dynamic";

/** Borra la sesión del servidor y la cookie. Belo mantiene el acceso ~15 min más (no hay revocación). */
export function POST(request: Request) {
  const cookie = desconectar(request);
  const respuesta = NextResponse.json(beloEstadoResponseSchema.parse({ modo: modoBelo(), conectado: false }));
  respuesta.cookies.set(cookie.nombre, cookie.valor, cookie.opciones);
  return respuesta;
}
