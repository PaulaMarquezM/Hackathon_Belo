import Link from "next/link";

import { HistorialRecibos } from "@/components/control/HistorialRecibos";

export default function ControlPage() {
  return <><div className="mx-auto max-w-4xl px-4 pt-6 sm:px-6"><Link className="text-sm font-semibold text-emerald-700" href="/">← Volver al inicio</Link></div><HistorialRecibos /></>;
}

