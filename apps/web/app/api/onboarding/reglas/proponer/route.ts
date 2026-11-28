import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { COOKIE_SESION_IA, generarConIA } from "@belo/agentes/ia";

import { proponerBorrador } from "@/app/(onboarding)/_lib/proponer";
import { mockDilemas } from "@/lib/contrato/mocks";
import { borradorReglasSchema, proponerReglasRequestSchema } from "@/lib/contrato/schemas";
import type { BorradorReglas } from "@/lib/contrato/types";

/**
 * Traduce las respuestas a un borrador de reglas con el helper de IA de Slice 3
 * (IA_MODELO_DILEMAS). El helper valida con borradorReglasSchema y reintenta una vez;
 * sin clave, con error o si la IA toca una regla, queda el mapeo determinista.
 * Nada sale activo: las reglas se activan recién en POST /api/reglas/confirmar.
 */
export async function POST(request: NextRequest) {
  const cuerpo = proponerReglasRequestSchema.safeParse(await request.json().catch(() => null));
  if (!cuerpo.success) {
    return NextResponse.json({ error: "Las respuestas no tienen el formato esperado.", code: "REQUEST_INVALIDO" }, { status: 400 });
  }

  const cookie = z.string().uuid().safeParse(request.cookies.get(COOKIE_SESION_IA)?.value);
  const sesion = cookie.success ? cookie.data : randomUUID();

  const { borrador, origen } = await proponerBorrador({
    respuestas: cuerpo.data.respuestas,
    dilemas: mockDilemas,
    generar: ({ sistema, contexto, respaldo }) =>
      generarConIA<BorradorReglas>({ uso: "dilemas", sesion, sistema, contexto, schema: borradorReglasSchema as z.ZodType<BorradorReglas>, respaldo }),
  });

  const respuesta = NextResponse.json(borradorReglasSchema.parse(borrador), {
    headers: { "Cache-Control": "private, no-store", "X-Origen-Borrador": origen },
  });
  if (!cookie.success) {
    respuesta.cookies.set(COOKIE_SESION_IA, sesion, {
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
      path: "/",
      maxAge: 86_400,
    });
  }
  return respuesta;
}
