import { NextResponse } from "next/server";

import { mockDilemas } from "@/lib/contrato/mocks";
import { dilemasResponseSchema } from "@/lib/contrato/schemas";

/** Los seis dilemas son fijos: la demo no depende de que la IA los genere en vivo. */
export function GET() {
  return NextResponse.json(dilemasResponseSchema.parse({ dilemas: mockDilemas }));
}
