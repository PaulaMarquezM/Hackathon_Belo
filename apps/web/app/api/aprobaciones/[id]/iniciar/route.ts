import { endpointPendiente } from "@/app/api/_placeholder";

export function POST() {
  return endpointPendiente("POST /api/aprobaciones/:propuestaId/iniciar");
}
