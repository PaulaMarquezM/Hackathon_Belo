import { cotizarPropuesta, errorBelo } from "@/app/api/aprobaciones/_flow";
import {
  cargarPropuesta,
  crearReciboDeterminista,
  evaluarYGuardar,
  guardarReciboSiNoExiste,
  reabrirPropuestaExpirada,
  respuestaError,
  transicionarPropuesta,
} from "@/app/api/propuestas/_control";
import { aprobacionIniciarRequestSchema, aprobacionIniciarResponseSchema } from "@/lib/contrato/schemas";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const entrada = aprobacionIniciarRequestSchema.safeParse(await request.json().catch(() => null));
  if (!entrada.success) return respuestaError("La persona que aprueba es obligatoria.", 400, "REQUEST_INVALIDO");

  try {
    const propuesta = await cargarPropuesta(id);
    if (!propuesta) return respuestaError("No encontramos esa propuesta.", 404, "PROPUESTA_NO_ENCONTRADA");
    if (["bloqueada", "rechazada", "ejecutada", "cancelada"].includes(propuesta.dato.estado)) {
      return respuestaError("Esta propuesta ya terminó. Generá una nueva para volver a probar.", 409, "PROPUESTA_FINALIZADA");
    }

    // Reevaluación #2: siempre ocurre justo antes de pedir una cotización.
    const listaParaEvaluar = await reabrirPropuestaExpirada(propuesta);
    const evaluacion = await evaluarYGuardar(request, listaParaEvaluar, true);
    if (evaluacion.decision.decision === "bloquear") {
      await guardarReciboSiNoExiste(
        evaluacion.propuesta.fuente,
        crearReciboDeterminista(evaluacion.propuesta.dato, evaluacion.decision, "bloqueado", null),
      );
      return respuestaError("La política bloqueó la operación antes de cotizar.", 409, "REGLA_REEVALUADA_BLOQUEA");
    }

    const apta = await transicionarPropuesta(evaluacion.propuesta, "apta_para_cotizar");
    const cotizacion = await cotizarPropuesta(request, apta.dato);
    await transicionarPropuesta(apta, "cotizada");
    return Response.json(aprobacionIniciarResponseSchema.parse({ cotizacion }));
  } catch (error) {
    const belo = errorBelo(error);
    if (belo) return respuestaError(belo.mensaje, belo.status, belo.codigo);
    return respuestaError(error instanceof Error ? error.message : "No se pudo iniciar la aprobación.", 500, "COTIZACION_FALLIDA");
  }
}
