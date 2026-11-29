import { NextResponse } from "next/server";

import { BeloError } from "@belo/belo";
import { completarConexion } from "@belo/belo/real/servidor";

export const dynamic = "force-dynamic";

/** Belo vuelve acá con ?code&state: se canjea por tokens que quedan solo en el servidor. */
export async function GET(request: Request) {
  try {
    const cookie = await completarConexion(request);
    const respuesta = NextResponse.redirect(new URL("/panel?belo=conectado", request.url));
    respuesta.cookies.set(cookie.nombre, cookie.valor, cookie.opciones);
    return respuesta;
  } catch (error) {
    const codigo = error instanceof BeloError ? error.code : "BELO_NO_CONECTADO";
    return NextResponse.redirect(new URL(`/panel?belo=error&codigo=${codigo}`, request.url));
  }
}
