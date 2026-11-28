import { endpointPendiente } from "@/app/api/_placeholder";

export function GET() {
  return endpointPendiente("GET /api/aprobaciones/:cotizacionId");
}
