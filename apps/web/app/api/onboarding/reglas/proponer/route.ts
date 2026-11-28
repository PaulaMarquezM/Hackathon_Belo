import { NextResponse } from "next/server";

import { proponerReglasDeterminista } from "@/app/(onboarding)/_lib/reglas";
import { mockDilemas } from "@/lib/contrato/mocks";
import { borradorReglasSchema, proponerReglasRequestSchema } from "@/lib/contrato/schemas";

/**
 * Traduce las respuestas a un borrador de reglas. Hoy usa el mapeo determinista.
 * Cuando Slice 3 publique el helper de IA, aquí se intenta primero la traducción
 * con IA_MODELO_DILEMAS (validada con borradorReglasSchema, un reintento) y este
 * mapeo queda como fallback.
 */
export async function POST(request: Request) {
  const cuerpo = proponerReglasRequestSchema.safeParse(await request.json().catch(() => null));
  if (!cuerpo.success) {
    return NextResponse.json({ error: "Las respuestas no tienen el formato esperado.", code: "REQUEST_INVALIDO" }, { status: 400 });
  }
  const borrador = proponerReglasDeterminista(cuerpo.data.respuestas, mockDilemas);
  return NextResponse.json(borradorReglasSchema.parse(borrador));
}
