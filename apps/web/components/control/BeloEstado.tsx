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

  // En modo simulado no hay nada que conectar: no mostramos botón ni etiqueta.
  if (estado.modo !== "real") return null;

  // Conectada: un punto verde discreto, en una sola línea, como un estado y no como un botón.
  if (estado.conectado) {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-slate-500">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-menta-600" />
        Belo conectado
      </span>
    );
  }

  return (
    <a className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full bg-violeta-50 px-3.5 text-sm font-semibold text-violeta active:opacity-70 [@media(hover:hover)]:hover:bg-violeta-100" href="/api/belo/conectar">
      <PlugZap className="h-4 w-4" />
      Conectar Belo
    </a>
  );
}
