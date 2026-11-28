import { calcularResumen } from "@belo/agentes/calculos";
import { cargarDatosOperativos } from "@/app/(operaciones)/_lib/datos";
import { resumenResponseSchema } from "@/lib/contrato/schemas";

export async function GET() {
  const datos = await cargarDatosOperativos();
  return Response.json(resumenResponseSchema.parse(calcularResumen(datos)), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
