import { AprobacionTemporal } from "@/components/control/AprobacionTemporal";

export default async function AprobarPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <AprobacionTemporal cotizacionId={token} />;
}

