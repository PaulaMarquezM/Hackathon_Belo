import { cotizarPropuesta, errorBelo, modoBelo, recuperarCotizacion } from "@/app/api/aprobaciones/_flow";
import {
  cargarDecision,
  cargarPropuesta,
  crearReciboDeterminista,
  evaluarYGuardar,
  guardarReciboSiNoExiste,
  reabrirPropuestaExpirada,
  respuestaError,
  transicionarPropuesta,
} from "@/app/api/propuestas/_control";
import { aprobacionIniciarRequestSchema, aprobacionIniciarResponseSchema } from "@/lib/contrato/schemas";

// Dentro del proceso, cada inicio espera al anterior antes de abrir otra cotización.
const inicios = new Map<string, Promise<Response>>();

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const entrada = aprobacionIniciarRequestSchema.safeParse(await request.json().catch(() => null));
  if (!entrada.success) return respuestaError("La persona que aprueba es obligatoria.", 400, "REQUEST_INVALIDO");

  const anterior = inicios.get(id) ?? Promise.resolve();
  const tarea = anterior.then(() => iniciar(request, id), () => iniciar(request, id));
  inicios.set(id, tarea);
  try {
    return await tarea;
  } finally {
    if (inicios.get(id) === tarea) inicios.delete(id);
  }
}

async function iniciar(request: Request, id: string): Promise<Response> {
  try {
    let propuesta = await cargarPropuesta(id);
    if (!propuesta) return respuestaError("No encontramos esa propuesta.", 404, "PROPUESTA_NO_ENCONTRADA");
    if (["bloqueada", "rechazada", "ejecutada", "cancelada"].includes(propuesta.dato.estado)) {
      return respuestaError("Esta propuesta ya terminó. Generá una nueva para volver a probar.", 409, "PROPUESTA_FINALIZADA");
    }

    if (propuesta.dato.estado === "cotizada" || propuesta.dato.estado === "aprobada_externamente") {
      const actual = await recuperarCotizacion(request, propuesta.dato);
      if (actual) {
        const approvalUrl = new URL(`/aprobar/${encodeURIComponent(actual.id)}`, request.url).href;
        return Response.json(aprobacionIniciarResponseSchema.parse({ cotizacion: { ...actual, approvalUrl } }));
      }
      if (modoBelo() !== "mock" || !propuesta.dato.metadata?.cotizacionId?.startsWith("cot-")) {
        return respuestaError("No encontramos el enlace de esta cotización.", 409, "COTIZACION_NO_ENCONTRADA");
      }
      propuesta = await transicionarPropuesta(propuesta, "expirada");
      const decision = await cargarDecision(id);
      if (decision) await guardarReciboSiNoExiste(propuesta.fuente, crearReciboDeterminista(propuesta.dato, decision, "expirado", null));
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
    await transicionarPropuesta(apta, "cotizada", cotizacion.id);
    return Response.json(aprobacionIniciarResponseSchema.parse({ cotizacion }));
  } catch (error) {
    const belo = errorBelo(error);
    if (belo) return respuestaError(belo.mensaje, belo.status, belo.codigo);
    return respuestaError(error instanceof Error ? error.message : "No se pudo iniciar la aprobación.", 500, "COTIZACION_FALLIDA");
  }
}
