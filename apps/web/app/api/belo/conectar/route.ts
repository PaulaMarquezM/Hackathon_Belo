import { NextResponse } from "next/server";

import { BeloError, modoBelo } from "@belo/belo";
import { iniciarConexion } from "@belo/belo/real/servidor";

export const dynamic = "force-dynamic";

/** Inicia OAuth con Belo (PKCE) y redirige al login de Belo. */
export async function GET(request: Request) {
  if (modoBelo() !== "real") {
    return NextResponse.redirect(new URL("/panel?belo=simulado", request.url));
  }
  try {
    const { url, cookie } = await iniciarConexion(request);
    const respuesta = NextResponse.redirect(url);
    respuesta.cookies.set(cookie.nombre, cookie.valor, cookie.opciones);
    return respuesta;
  } catch (error) {
    const codigo = error instanceof BeloError ? error.code : "BELO_NO_CONECTADO";
    return NextResponse.redirect(new URL(`/panel?belo=error&codigo=${codigo}`, request.url));
  }
}
