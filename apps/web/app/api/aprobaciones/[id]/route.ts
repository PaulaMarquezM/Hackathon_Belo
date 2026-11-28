import { cargarCotizacion, cotizacionExpirada, errorBelo } from "@/app/api/aprobaciones/_flow";
import {
  actualizarAprobador,
  cargarDecision,
  cargarPropuestaCotizada,
  crearReciboDeterminista,
  guardarReciboSiNoExiste,
  respuestaError,
  transicionarPropuesta,
} from "@/app/api/propuestas/_control";
import { aprobacionObtenerResponseSchema } from "@/lib/contrato/schemas";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  try {
    const cotizacion = await cargarCotizacion(request, id);
    if (!cotizacion) return respuestaError("No encontramos esa cotización.", 404, "COTIZACION_NO_ENCONTRADA");
    let propuesta = await cargarPropuestaCotizada(cotizacion);
    if (!propuesta) return respuestaError("No encontramos la propuesta de esta cotización.", 404, "PROPUESTA_NO_ENCONTRADA");
    let decision = await cargarDecision(propuesta.dato.id);

    if ((cotizacion.estado === "pendiente" && cotizacionExpirada(cotizacion)) || cotizacion.estado === "expirada") {
      propuesta = await transicionarPropuesta(propuesta, "expirada");
      if (decision) await guardarReciboSiNoExiste(propuesta.fuente, crearReciboDeterminista(propuesta.dato, decision, "expirado", null));
    } else if (cotizacion.estado === "confirmada" && propuesta.dato.estado === "cotizada") {
      propuesta = await transicionarPropuesta(propuesta, "aprobada_externamente");
      if (decision) decision = await actualizarAprobador(decision, propuesta.fuente, "Belo");
    } else if (cotizacion.estado === "rechazada" && propuesta.dato.estado === "cotizada") {
      propuesta = await transicionarPropuesta(propuesta, "rechazada");
      if (decision) {
        decision = await actualizarAprobador(decision, propuesta.fuente, "Belo");
        await guardarReciboSiNoExiste(propuesta.fuente, crearReciboDeterminista(propuesta.dato, decision, "rechazado", "Belo"));
      }
    } else if (cotizacion.estado === "ejecutada" && ["cotizada", "aprobada_externamente"].includes(propuesta.dato.estado)) {
      propuesta = await transicionarPropuesta(propuesta, "ejecutada");
      if (decision) {
        decision = await actualizarAprobador(decision, propuesta.fuente, "Belo");
        await guardarReciboSiNoExiste(propuesta.fuente, crearReciboDeterminista(propuesta.dato, decision, "ejecutado", "Belo"));
      }
    }

    return Response.json(aprobacionObtenerResponseSchema.parse({ cotizacion, propuesta: propuesta.dato, decision }));
  } catch (error) {
    const belo = errorBelo(error);
    if (belo) return respuestaError(belo.mensaje, belo.status, belo.codigo);
    return respuestaError(error instanceof Error ? error.message : "No se pudo consultar la cotización.", 500, "COTIZACION_FALLIDA");
  }
}
