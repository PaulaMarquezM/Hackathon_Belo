"use client";

import { ChevronRight, ReceiptText } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { nombreRegla } from "@/components/control/decisionCopy";
import { IconoCirculo, Pantalla, Titulo } from "@/components/onboarding/ui";
import { mockRecibo } from "@/lib/contrato/mocks";
import type { Recibo } from "@/lib/contrato/types";

const clasesEstado: Record<Recibo["estado"], string> = {
  ejecutado: "bg-menta-50 text-menta-800",
  bloqueado: "bg-rose-50 text-rose-600",
  rechazado: "bg-amber-50 text-amber-700",
  expirado: "bg-slate-100 text-slate-500",
};

const etiquetaEstado: Record<Recibo["estado"], string> = {
  ejecutado: "Pagado",
  bloqueado: "No pago",
  rechazado: "Rechazado",
  expirado: "Vencido",
};

const filtros: Array<{ id: "todos" | Recibo["estado"]; etiqueta: string }> = [
  { id: "todos", etiqueta: "Todos" },
  { id: "ejecutado", etiqueta: "Ejecutados" },
  { id: "bloqueado", etiqueta: "Bloqueados" },
  { id: "rechazado", etiqueta: "Rechazados" },
  { id: "expirado", etiqueta: "Expirados" },
];

function dinero(monto: number, moneda: string) {
  if (moneda === "USDC") return `${new Intl.NumberFormat("es-EC", { maximumFractionDigits: 2 }).format(monto)} USDC`;
  return new Intl.NumberFormat("es-EC", { style: "currency", currency: moneda, maximumFractionDigits: 2 }).format(monto);
}

function textoRecibo(recibo: Recibo) {
  return recibo.reglasAplicadas.reduce((texto, id) => {
    const nombre = nombreRegla(id);
    // Los recibos creados antes de la UI legible normalizaban guiones a
    // espacios. Cubrimos ambos formatos para que el historial persistido no
    // vuelva a mostrar UUIDs técnicos.
    return texto.replaceAll(id, nombre).replaceAll(id.replaceAll("-", " "), nombre);
  }, recibo.texto);
}

export function HistorialRecibos() {
  const router = useRouter();
  const [recibos, setRecibos] = useState<Recibo[]>([mockRecibo]);
  const [error, setError] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<"todos" | Recibo["estado"]>("todos");

  useEffect(() => {
    void fetch("/api/recibos", { cache: "no-store" })
      .then(async (respuesta) => {
        const datos = (await respuesta.json()) as { recibos?: Recibo[]; error?: string };
        if (!respuesta.ok) throw new Error(datos.error ?? "No pudimos cargar el historial.");
        setRecibos(datos.recibos ?? []);
      })
      .catch((causa: unknown) => setError(causa instanceof Error ? causa.message : "No pudimos cargar el historial."));
  }, []);

  const recibosFiltrados = filtro === "todos" ? recibos : recibos.filter((recibo) => recibo.estado === filtro);

  return (
    <Pantalla onAtras={() => router.push("/")}>
      <Titulo bajada="Cada decisión queda clara y a mano." titulo="Tus recibos" />
      {error && <p className="rounded-xl bg-rose-50 p-3 text-[13px] leading-5 text-rose-600">{error}</p>}
      <div aria-label="Filtrar recibos" className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist">
        {filtros.map((opcion) => {
          const seleccionada = filtro === opcion.id;
          return (
            <button
              aria-pressed={seleccionada}
              className={`min-h-11 shrink-0 rounded-full px-4 text-[13px] font-semibold transition ${seleccionada ? "bg-violeta text-white" : "bg-violeta-50 text-violeta hover:bg-violeta-100"}`}
              key={opcion.id}
              onClick={() => setFiltro(opcion.id)}
              role="tab"
              type="button"
            >
              {opcion.etiqueta}
            </button>
          );
        })}
      </div>
      <section aria-label="Historial de recibos" className="space-y-3">
        {recibosFiltrados.map((recibo) => (
          <article className="rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.06)]" key={recibo.id}>
            <div className="flex items-start gap-3">
              <IconoCirculo icono={ReceiptText} tono={recibo.estado === "ejecutado" ? "menta" : recibo.estado === "bloqueado" ? "rosa" : "ambar"} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[15px] font-semibold text-slate-900">{etiquetaEstado[recibo.estado]}</p>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${clasesEstado[recibo.estado]}`}>{etiquetaEstado[recibo.estado]}</span>
                </div>
                <p className="mt-1 text-[13px] leading-5 text-slate-500">{textoRecibo(recibo)}</p>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <p className="text-[13px] text-slate-500">{new Date(recibo.creadoEn).toLocaleDateString("es-EC", { day: "numeric", month: "short", year: "numeric" })}</p>
              <p className="text-[15px] font-bold tabular-nums text-slate-900">{dinero(recibo.monto, recibo.moneda)}</p>
            </div>
          </article>
        ))}
        {!error && recibos.length === 0 && (
          <div className="rounded-2xl bg-white p-5 text-center shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
            <IconoCirculo icono={ReceiptText} tono="violeta" grande />
            <p className="mt-3 text-[15px] font-semibold text-slate-900">Todavía no hay recibos</p>
            <p className="mt-1 text-[13px] text-slate-500">Cuando decidas sobre una operación, va a aparecer acá.</p>
          </div>
        )}
        {!error && recibos.length > 0 && recibosFiltrados.length === 0 && (
          <div className="rounded-2xl bg-white p-5 text-center shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
            <p className="text-[15px] font-semibold text-slate-900">No hay recibos de este tipo</p>
            <p className="mt-1 text-[13px] text-slate-500">Probá con otro filtro para ver tus decisiones.</p>
          </div>
        )}
      </section>
      <button className="mt-4 flex min-h-11 w-full items-center justify-center gap-1 rounded-full text-sm font-semibold text-violeta" onClick={() => router.push("/")} type="button">
        Volver al inicio
        <ChevronRight className="h-4 w-4 rotate-180" />
      </button>
    </Pantalla>
  );
}
