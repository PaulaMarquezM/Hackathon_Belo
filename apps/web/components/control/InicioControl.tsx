"use client";

import Link from "next/link";
import { BarChart3, ChevronRight, MessageCircle, ReceiptText, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";

import type { DatosOperativos } from "@belo/agentes/calculos";
import type { resumirUsoIA } from "@belo/agentes/ia";
import { BeloEstado } from "@/components/control/BeloEstado";
import { PropuestaCard } from "@/components/control/PropuestaCard";
import { Chat } from "@/components/operaciones/Chat";
import { CostoIA } from "@/components/operaciones/CostoIA";
import { Resumen } from "@/components/operaciones/Resumen";
import { IconoCirculo, Pantalla, Titulo } from "@/components/onboarding/ui";
import type { Decision, Propuesta } from "@/lib/contrato/types";

type UsoIA = ReturnType<typeof resumirUsoIA>;

function EnlaceInicio({
  href,
  icono,
  titulo,
  bajada,
}: {
  href: string;
  icono: typeof ReceiptText;
  titulo: string;
  bajada: string;
}) {
  return (
    <Link
      className="flex min-h-16 items-center gap-3 rounded-2xl bg-white p-3 shadow-[0_1px_3px_rgba(15,23,42,0.06)] transition hover:bg-violeta-50"
      href={href}
    >
      <IconoCirculo icono={icono} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-slate-900">{titulo}</span>
        <span className="block truncate text-[13px] text-slate-500">{bajada}</span>
      </span>
      <ChevronRight className="h-5 w-5 text-violeta" />
    </Link>
  );
}

export function InicioControl({
  propuestaInicial,
  decisionInicial,
  datos,
  usoIA,
}: {
  propuestaInicial: Propuesta | null;
  decisionInicial: Decision | null;
  datos: DatosOperativos;
  usoIA: UsoIA;
}) {
  const [propuesta, setPropuesta] = useState(propuestaInicial);
  const [decision, setDecision] = useState(decisionInicial);
  const [versionPropuesta, setVersionPropuesta] = useState(0);
  const [errorPropuesta, setErrorPropuesta] = useState<string | null>(null);
  const movimientos = useMemo(
    () =>
      Object.fromEntries(
        datos.movimientos.map((movimiento) => [
          movimiento.id,
          `${new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(movimiento.fecha))} · ${movimiento.destino} · ${movimiento.moneda} ${movimiento.monto}`,
        ]),
      ),
    [datos.movimientos],
  );

  function recibirPropuesta(propuestaPreparada: Propuesta) {
    setErrorPropuesta(null);
    setPropuesta(propuestaPreparada);
    setDecision(null);
    setVersionPropuesta((versionActual) => versionActual + 1);
  }

  async function generarNuevaPropuestaDemo() {
    setErrorPropuesta(null);
    try {
      const respuesta = await fetch("/api/propuestas/demo", { method: "POST" });
      const datos = (await respuesta.json().catch(() => ({}))) as { propuesta?: Propuesta; error?: string };
      if (!respuesta.ok || !datos.propuesta) throw new Error(datos.error ?? "No pudimos crear una nueva propuesta.");
      recibirPropuesta(datos.propuesta);
    } catch (error) {
      setErrorPropuesta(error instanceof Error ? error.message : "No pudimos crear una nueva propuesta.");
    }
  }

  return (
    <Pantalla>
      <div className="flex items-start justify-between gap-3">
        <Titulo bajada="Tus permisos y operaciones, en un solo lugar." titulo="Hola, ¿qué querés revisar?" />
        <BeloEstado />
      </div>

      <section aria-label="Resumen de tu dinero">
        <Resumen datos={datos} onPropuestaPreparada={recibirPropuesta} />
      </section>

      {propuesta && !datos.problemaHistorial && <section aria-labelledby="propuesta-title" className="mt-5">
        <div className="mb-2 flex items-center gap-2">
          <IconoCirculo icono={SlidersHorizontal} tono="ambar" />
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900" id="propuesta-title">Para vos</h2>
            <p className="text-[13px] text-slate-500">La propuesta se revisa antes de mover dinero.</p>
          </div>
        </div>
        <PropuestaCard
          decisionInicial={decision?.propuestaId === propuesta.id ? decision : null}
          key={`${propuesta.id}-${versionPropuesta}`}
          onNuevaPropuestaDemo={propuestaInicial ? () => void generarNuevaPropuestaDemo() : undefined}
          propuestaInicial={propuesta}
        />
        {errorPropuesta && <p className="mt-2 rounded-xl bg-rose-50 p-3 text-[13px] leading-5 text-rose-600">{errorPropuesta}</p>}
      </section>}

      <section aria-labelledby="chat-title" className="mt-5 rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
        <div className="mb-4 flex items-center gap-3">
          <IconoCirculo icono={MessageCircle} />
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900" id="chat-title">Preguntale a tu analista</h2>
            <p className="text-[13px] text-slate-500">Responde según tus movimientos.</p>
          </div>
        </div>
        <Chat integrada movimientos={movimientos} />
      </section>

      <section className="mt-5" aria-label="Costo de inteligencia artificial">
        <CostoIA uso={usoIA} />
      </section>

      <section className="mt-5 space-y-2" aria-label="Más opciones">
        <EnlaceInicio bajada="Reglas que cuidan tus movimientos" href="/onboarding" icono={SlidersHorizontal} titulo="Configurar permisos" />
        <EnlaceInicio bajada="Probá tus reglas con 90 días" href="/onboarding" icono={BarChart3} titulo="Simular tus reglas" />
        <EnlaceInicio bajada="Probá las garantías del motor" href="/nucleo" icono={ShieldCheck} titulo="Modo ataque" />
        <EnlaceInicio bajada="Decisiones y comprobantes guardados" href="/control" icono={ReceiptText} titulo="Ver recibos" />
      </section>
    </Pantalla>
  );
}
