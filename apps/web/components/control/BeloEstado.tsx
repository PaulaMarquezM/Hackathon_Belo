"use client";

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
      <span className={`rounded-full px-3 py-1 text-xs font-bold ${esReal ? "bg-violet-100 text-violet-800" : "bg-slate-200 text-slate-700"}`}>
        {esReal ? "Belo real" : "Simulado"}
      </span>
      {!estado.conectado && (
        <a className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800" href="/api/belo/conectar">
          Conectar Belo
        </a>
      )}
    </div>
  );
}
