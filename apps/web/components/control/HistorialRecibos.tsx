"use client";

import { ReceiptText } from "lucide-react";
import { useEffect, useState } from "react";

import { etiquetaFreno, explicacionFreno, nombreRegla } from "@/components/control/decisionCopy";
import { MenuPrincipal } from "@/components/control/MenuPrincipal";
import { IconoCirculo, Pantalla, Titulo } from "@/components/onboarding/ui";
import { recibosResponseSchema, type ReciboOrden } from "@/lib/contrato/schemas";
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
  // Igual que en la app de Belo: la moneda adelante, sin el signo $ ambiguo.
  return `${moneda} ${monto.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`;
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

type Estado = Recibo["estado"] | "simulado";
interface Entrada {
  id: string;
  creadoEn: string;
  titulo: string;
  etiqueta: string;
  texto: string;
  instruccion?: string;
  importe?: string;
  estado: Estado;
  tambienRechazado?: boolean;
}

function entradaDeRecibo(recibo: Recibo): Entrada {
  return {
    id: recibo.id, creadoEn: recibo.creadoEn, titulo: etiquetaEstado[recibo.estado],
    etiqueta: etiquetaEstado[recibo.estado], texto: textoRecibo(recibo), estado: recibo.estado,
    importe: dinero(recibo.monto, recibo.moneda),
  };
}

function entradaDeOrden({ id, creadoEn, instruccion, resultado }: ReciboOrden): Entrada {
  const { entendi, decision, pedidoDeFreno } = resultado;
  const explicacion = resultado.explicacion === "La operación se detuvo en la simulación por tu pedido."
    ? explicacionFreno
    : resultado.explicacion;
  const etiquetas = { permitir: "Permitido por tus reglas", preguntar: "Requiere confirmación", bloquear: "Bloqueado por tus reglas" };
  return {
    id, creadoEn, instruccion, titulo: "Orden al agente",
    etiqueta: pedidoDeFreno ? etiquetaFreno[pedidoDeFreno] : decision ? etiquetas[decision] : "Faltan datos",
    estado: pedidoDeFreno === "rechazar" ? "rechazado" : decision === "bloquear" ? "bloqueado" : "simulado",
    tambienRechazado: pedidoDeFreno === "rechazar_y_bloquear",
    texto: [explicacion ?? resultado.respuesta, resultado.nota].filter(Boolean).join(" "),
    importe: entendi ? dinero(entendi.monto, entendi.moneda) : undefined,
  };
}

export function HistorialRecibos() {
  const [recibos, setRecibos] = useState<Entrada[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<"todos" | Recibo["estado"]>("todos");

  useEffect(() => {
    let activo = true;
    void fetch("/api/recibos", { cache: "no-store" })
      .then(async (respuesta) => {
        if (!respuesta.ok) throw new Error("No pudimos cargar el historial.");
        const datos = recibosResponseSchema.parse(await respuesta.json());
        const entradas = [...datos.recibos.map(entradaDeRecibo), ...datos.ordenes.map(entradaDeOrden)];
        if (activo) setRecibos(entradas.sort((a, b) => Date.parse(b.creadoEn) - Date.parse(a.creadoEn)));
      })
      .catch(() => { if (activo) setError("No pudimos cargar el historial."); })
      .finally(() => { if (activo) setCargando(false); });
    return () => { activo = false; };
  }, []);

  const recibosFiltrados = recibos.filter((r) =>
    filtro === "todos" || r.estado === filtro || (filtro === "rechazado" && r.tambienRechazado));

  return (
    <Pantalla menu={<MenuPrincipal actual="recibos" />}>
      <Titulo bajada="Cada decisión queda clara y a mano." titulo="Tus recibos" />
      {error && <p className="rounded-xl bg-rose-50 p-3 text-[13px] leading-5 text-rose-600">{error}</p>}
      <div aria-label="Filtrar recibos" className="-mx-5 mb-3 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist">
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
                  <p className="text-[15px] font-semibold text-slate-900">{recibo.titulo}</p>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${recibo.estado === "simulado" ? "bg-slate-100 text-slate-700" : clasesEstado[recibo.estado]}`}>{recibo.etiqueta}</span>
                </div>
                {recibo.instruccion && <p className="mt-2 break-words text-[15px] text-slate-900">«{recibo.instruccion}»</p>}
                <p className="mt-1 text-[13px] leading-5 text-slate-500">{recibo.texto}</p>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <p className="text-[13px] text-slate-500">{new Date(recibo.creadoEn).toLocaleDateString("es-EC", { day: "numeric", month: "short", year: "numeric" })}</p>
              {recibo.importe && <p className="text-[15px] font-bold tabular-nums text-slate-900">{recibo.importe}</p>}
            </div>
          </article>
        ))}
        {cargando && <p role="status" className="text-sm text-slate-500">Cargando recibos…</p>}
        {!cargando && !error && recibos.length === 0 && (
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
    </Pantalla>
  );
}
