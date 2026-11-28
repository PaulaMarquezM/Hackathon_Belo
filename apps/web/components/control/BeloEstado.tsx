"use client";

import { Check, PlugZap } from "lucide-react";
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

  if (estado.conectado) {
    return (
      <span className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-menta-50 px-3 text-sm font-semibold text-menta-800">
        <Check className="h-4 w-4" />
        Belo conectado
      </span>
    );
  }

  return (
    <a className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-violeta-50 px-3 text-sm font-semibold text-violeta transition hover:bg-violeta-100" href="/api/belo/conectar">
      <PlugZap className="h-4 w-4" />
      Conectar Belo
    </a>
  );
}
