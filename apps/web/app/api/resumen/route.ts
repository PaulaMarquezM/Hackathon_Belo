import { calcularResumen } from "@belo/agentes/calculos";
import { cargarDatosOperativos } from "@/app/(operaciones)/_lib/datos";
import { resumenResponseSchema } from "@/lib/contrato/schemas";

export async function GET() {
  const datos = await cargarDatosOperativos();
  if (datos.problemaHistorial) {
    const { codigo, mensaje, estado } = datos.problemaHistorial;
    return Response.json({ code: codigo, error: mensaje }, { status: estado, headers: { "Cache-Control": "private, no-store" } });
  }
  return Response.json(resumenResponseSchema.parse(calcularResumen(datos)), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
