import { cargarCotizacionMock, cotizacionExpirada, guardarCotizacionMock, modoBelo } from "@/app/api/aprobaciones/_flow";
import {
  cargarDecision,
  cargarPropuesta,
  crearReciboDeterminista,
  guardarRecibo,
  respuestaError,
  transicionarPropuesta,
} from "@/app/api/propuestas/_control";
import { aprobacionObtenerResponseSchema } from "@/lib/contrato/schemas";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (modoBelo() === "real") {
    return respuestaError("Belo real aún no está conectado para consultar esta cotización.", 503, "BELO_NO_CONECTADO");
  }

  try {
    let cotizacion = cargarCotizacionMock(id);
    if (!cotizacion) return respuestaError("No encontramos esa cotización.", 404, "COTIZACION_NO_ENCONTRADA");
    const propuesta = await cargarPropuesta(cotizacion.propuestaId);
    if (!propuesta) return respuestaError("No encontramos la propuesta de esta cotización.", 404, "PROPUESTA_NO_ENCONTRADA");

    if (cotizacion.estado === "pendiente" && cotizacionExpirada(cotizacion)) {
      cotizacion = guardarCotizacionMock({ ...cotizacion, estado: "expirada" });
      const expirada = await transicionarPropuesta(propuesta, "expirada");
      const decision = await cargarDecision(expirada.dato.id);
      if (decision) await guardarRecibo(expirada.fuente, crearReciboDeterminista(expirada.dato, decision, "expirado", null));
    }

    const decision = await cargarDecision(propuesta.dato.id);
    return Response.json(aprobacionObtenerResponseSchema.parse({ cotizacion, propuesta: propuesta.dato, decision }));
  } catch (error) {
    return respuestaError(error instanceof Error ? error.message : "No se pudo consultar la cotización.", 500, "COTIZACION_FALLIDA");
  }
}
