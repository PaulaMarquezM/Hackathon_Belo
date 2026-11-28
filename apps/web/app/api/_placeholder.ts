import { NextResponse } from "next/server";

export function endpointPendiente(endpoint: string) {
  return NextResponse.json(
    { error: `La ruta ${endpoint} es un placeholder de Día 0.`, code: "NOT_IMPLEMENTED" },
    { status: 501 },
  );
}
