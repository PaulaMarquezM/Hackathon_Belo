import { NextResponse } from "next/server";

import { guardarReglasActivas } from "@/app/(onboarding)/_lib/almacen-reglas";
import { confirmarReglasRequestSchema, reglasResponseSchema } from "@/lib/contrato/schemas";

/** Única forma de activar reglas: una confirmación explícita de la persona. */
export async function POST(request: Request) {
  const cuerpo = confirmarReglasRequestSchema.safeParse(await request.json().catch(() => null));
  if (!cuerpo.success) {
    return NextResponse.json({ error: "Alguna regla no es válida para el catálogo.", code: "REGLAS_INVALIDAS" }, { status: 400 });
  }
  const tipos = cuerpo.data.reglas.map((regla) => regla.tipo);
  if (new Set(tipos).size !== tipos.length) {
    return NextResponse.json({ error: "Hay dos reglas del mismo tipo.", code: "REGLAS_DUPLICADAS" }, { status: 400 });
  }
  const reglas = await guardarReglasActivas(cuerpo.data.reglas);
  return NextResponse.json(reglasResponseSchema.parse({ reglas }));
}
