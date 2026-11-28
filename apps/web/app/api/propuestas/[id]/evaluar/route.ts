import {
  cargarPropuesta,
  crearReciboDeterminista,
  evaluarYGuardar,
  guardarReciboSiNoExiste,
  reabrirPropuestaExpirada,
  respuestaError,
} from "@/app/api/propuestas/_control";
import { propuestaEvaluarResponseSchema } from "@/lib/contrato/schemas";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  try {
    const propuesta = await cargarPropuesta(id);
    if (!propuesta) return respuestaError("No encontramos esa propuesta.", 404, "PROPUESTA_NO_ENCONTRADA");

    const listaParaEvaluar = await reabrirPropuestaExpirada(propuesta);
    const resultado = await evaluarYGuardar(request, listaParaEvaluar, false);
    if (resultado.decision.decision === "bloquear") {
      await guardarReciboSiNoExiste(
        resultado.propuesta.fuente,
        crearReciboDeterminista(resultado.propuesta.dato, resultado.decision, "bloqueado", null),
      );
    }

    return Response.json(
      propuestaEvaluarResponseSchema.parse({
        propuesta: resultado.propuesta.dato,
        resultado: resultado.resultado,
        decision: resultado.decision,
      }),
    );
  } catch (error) {
    return respuestaError(error instanceof Error ? error.message : "No se pudo evaluar la propuesta.", 500, "EVALUACION_FALLIDA");
  }
}
