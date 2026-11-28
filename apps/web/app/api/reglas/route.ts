import { NextResponse } from "next/server";

import { leerReglas } from "@/app/(onboarding)/_lib/almacen-reglas";
import { reglasResponseSchema } from "@/lib/contrato/schemas";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(reglasResponseSchema.parse({ reglas: await leerReglas() }));
}
