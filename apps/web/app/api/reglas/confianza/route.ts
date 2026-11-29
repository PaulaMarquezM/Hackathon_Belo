import { NextResponse } from "next/server";
import { z } from "zod";

import { guardarReglasActivas, leerReglasOperativas } from "@/app/(onboarding)/_lib/almacen-reglas";
import { cambiarConfianza } from "@/lib/confianza";
import { montoSchema, textoCortoSchema } from "@/lib/contrato/schemas";

export const dynamic = "force-dynamic";

const pedidoSchema = z
  .object({ destino: textoCortoSchema, monto: montoSchema.max(100_000).nullable() })
  .strict();

/**
 * POST { destino, monto }: la persona le da confianza a un comercio hasta `monto`
 * (o se la quita con `monto: null`). Solo cambia el parámetro `confianza` de las reglas de monto.
 */
export async function POST(request: Request) {
  const pedido = pedidoSchema.safeParse(await request.json().catch(() => null));
  if (!pedido.success) return NextResponse.json({ error: "Revisá el comercio y el monto.", code: "VALIDACION" }, { status: 400 });
  const reglas = await leerReglasOperativas();
  if (!reglas.some((r) => r.activa && (r.tipo === "max_por_pago" || r.tipo === "max_diario_destinatario"))) {
    return NextResponse.json({ error: "No tenés límites de monto activos.", code: "SIN_LIMITES" }, { status: 409 });
  }
  const nuevas = await guardarReglasActivas(cambiarConfianza(reglas, pedido.data.destino, pedido.data.monto));
  return NextResponse.json({ reglas: nuevas });
}
