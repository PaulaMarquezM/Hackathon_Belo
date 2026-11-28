"use client";

import { PlugZap } from "lucide-react";
import { useEffect, useState } from "react";

type EstadoBelo = { modo: "real" | "mock"; conectado: boolean };

export function BeloEstado() {
  const [estado, setEstado] = useState<EstadoBelo>({ modo: "mock", conectado: false });

  useEffect(() => {
    void fetch("/api/belo/estado", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((respuesta: EstadoBelo | null) => respuesta && setEstado(respuesta))
      .catch(() => undefined);
  }, []);

  const esReal = estado.modo === "real";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${esReal ? "bg-violeta-50 text-violeta-700" : "bg-slate-100 text-slate-500"}`}>
        {esReal ? "Belo real" : "Simulado"}
      </span>
      {!estado.conectado && (
        <a className="inline-flex min-h-11 items-center gap-2 rounded-full bg-violeta-50 px-3 text-sm font-semibold text-violeta transition hover:bg-violeta-100" href="/api/belo/conectar">
          <PlugZap className="h-4 w-4" />
          Conectar Belo
        </a>
      )}
    </div>
  );
}
