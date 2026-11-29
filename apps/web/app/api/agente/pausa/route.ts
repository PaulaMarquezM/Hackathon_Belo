import { NextResponse } from "next/server";
import { z } from "zod";

import { guardarPausa, leerPausa } from "@/app/(onboarding)/_lib/almacen-reglas";

export const dynamic = "force-dynamic";

/** GET: ¿está pausado el agente? */
export async function GET() {
  return NextResponse.json(await leerPausa());
}

const pedidoSchema = z.object({ pausado: z.boolean() }).strict();

/** POST { pausado }: botón de pánico. Pausar es inmediato; reactivar lo confirma la pantalla. */
export async function POST(request: Request) {
  const pedido = pedidoSchema.safeParse(await request.json().catch(() => null));
  if (!pedido.success) return NextResponse.json({ error: "Mandá { pausado: true | false }.", code: "VALIDACION" }, { status: 400 });
  try {
    return NextResponse.json(await guardarPausa(pedido.data.pausado));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "No pudimos cambiar la pausa.", code: "PAUSA" }, { status: 500 });
  }
}
