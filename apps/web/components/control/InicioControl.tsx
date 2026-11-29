"use client";

import Link from "next/link";
import {
  BarChart3,
  ChevronRight,
  House,
  MessageCircle,
  ReceiptText,
  ShieldCheck,
  SlidersHorizontal,
  Inbox,
} from "lucide-react";
import { useMemo, useState } from "react";

import type { DatosOperativos } from "@belo/agentes/calculos";
import { BeloEstado } from "@/components/control/BeloEstado";
import { MenuPrincipal } from "@/components/control/MenuPrincipal";
import { PropuestaCard } from "@/components/control/PropuestaCard";
import { Chat } from "@/components/operaciones/Chat";
import { Resumen } from "@/components/operaciones/Resumen";
import { IconoCirculo, Pantalla, Titulo } from "@/components/onboarding/ui";
import type { Decision, Propuesta } from "@/lib/contrato/types";

type Pestana = "inicio" | "propuestas";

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
        <span className="block text-[15px] font-semibold text-slate-900">
          {titulo}
        </span>
        <span className="block truncate text-[13px] text-slate-500">
          {bajada}
        </span>
      </span>
      <ChevronRight className="h-5 w-5 text-violeta" />
    </Link>
  );
}

export function InicioControl({
  propuestaInicial,
  decisionInicial,
  datos,
  pestanaInicial = "inicio",
  modoDemo = false,
}: {
  /** Modo simulado: permite crear otra propuesta de prueba. */
  modoDemo?: boolean;
  pestanaInicial?: Pestana;
  propuestaInicial: Propuesta | null;
  decisionInicial: Decision | null;
  datos: DatosOperativos;
}) {
  const [pestana, setPestana] = useState<Pestana>(pestanaInicial);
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
    // Una propuesta nueva se revisa en su propia pestaña.
    cambiarPestana("propuestas");
  }

  function cambiarPestana(nueva: Pestana) {
    setPestana(nueva);
    window.scrollTo({ top: 0 });
  }

  async function generarNuevaPropuestaDemo() {
    setErrorPropuesta(null);
    try {
      const respuesta = await fetch("/api/propuestas/demo", { method: "POST" });
      const datos = (await respuesta.json().catch(() => ({}))) as {
        propuesta?: Propuesta;
        error?: string;
      };
      if (!respuesta.ok || !datos.propuesta)
        throw new Error(datos.error ?? "No pudimos crear una nueva propuesta.");
      recibirPropuesta(datos.propuesta);
    } catch (error) {
      setErrorPropuesta(
        error instanceof Error
          ? error.message
          : "No pudimos crear una nueva propuesta.",
      );
    }
  }

  return (
    <Pantalla
      derecha={<BeloEstado />}
      menu={
        <MenuPrincipal
          actual={pestana}
          onSeccion={(seccion) => {
            if (seccion !== "inicio" && seccion !== "propuestas") return false;
            cambiarPestana(seccion);
            return true;
          }}
        />
      }
      pieSoloCelular
      pie={<BarraPestanas actual={pestana} onCambiar={cambiarPestana} />}
    >
      {pestana === "inicio" ? (
        <>
          <Titulo
            bajada="Tus permisos y operaciones, en un solo lugar."
            titulo="Hola, ¿qué querés revisar?"
          />

          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
            <section aria-label="Resumen de tu dinero">
              <Resumen datos={datos} onPropuestaPreparada={recibirPropuesta} />
            </section>

            <section
              aria-labelledby="chat-title"
              className="mt-5 rounded-2xl lg:sticky lg:top-20 lg:mt-0 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.06)]"
            >
              <div className="mb-4 flex items-center gap-3">
                <IconoCirculo icono={MessageCircle} />
                <div>
                  <h2
                    className="text-[15px] font-semibold text-slate-900"
                    id="chat-title"
                  >
                    Preguntale a tu analista
                  </h2>
                  <p className="text-[13px] text-slate-500">
                    Responde según tus movimientos.
                  </p>
                </div>
              </div>
              <Chat integrada movimientos={movimientos} />
            </section>
          </div>

          <section
            className="mt-5 space-y-2 lg:hidden"
            aria-label="Más opciones"
          >
            <EnlaceInicio
              bajada="Mirá y cambiá tus reglas"
              href="/onboarding"
              icono={SlidersHorizontal}
              titulo="Configurar permisos"
            />
            <EnlaceInicio
              bajada="Qué habría pasado en tus últimos 90 días"
              href="/onboarding?ver=simulador"
              icono={BarChart3}
              titulo="Simular tus reglas"
            />
            <EnlaceInicio
              bajada="Probá las garantías del motor"
              href="/nucleo"
              icono={ShieldCheck}
              titulo="Modo ataque"
            />
            <EnlaceInicio
              bajada="Decisiones y comprobantes guardados"
              href="/control"
              icono={ReceiptText}
              titulo="Ver recibos"
            />
          </section>
        </>
      ) : (
        <section aria-label="Propuestas" className="lg:max-w-2xl">
          <Titulo
            titulo="Propuestas"
            bajada="Lo que te propongo hacer con tu plata. Nada se mueve sin tu OK."
          />
          {propuesta && !datos.problemaHistorial ? (
            <PropuestaCard
              decisionInicial={
                decision?.propuestaId === propuesta.id ? decision : null
              }
              key={`${propuesta.id}-${versionPropuesta}`}
              onNuevaPropuestaDemo={
                modoDemo
                  ? () => void generarNuevaPropuestaDemo()
                  : undefined
              }
              propuestaInicial={propuesta}
            />
          ) : (
            <div className="rounded-2xl bg-white p-5 text-center shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
              <p className="text-[15px] font-semibold text-slate-900">
                {datos.problemaHistorial?.mensaje ??
                  "No tenés propuestas pendientes"}
              </p>
              {!datos.problemaHistorial && (
                <p className="mt-1 text-[13px] text-slate-500">
                  Lo que ya decidiste quedó en tus recibos.
                </p>
              )}
              <div className="mt-4 flex flex-col gap-2">
                <Link
                  className="grid h-12 place-items-center rounded-full bg-violeta-50 text-[15px] font-semibold text-violeta"
                  href="/control"
                >
                  Ver recibos
                </Link>
                {modoDemo && !datos.problemaHistorial && (
                  <button
                    className="h-12 rounded-full text-[15px] font-semibold text-violeta active:bg-violeta-50"
                    onClick={() => void generarNuevaPropuestaDemo()}
                    type="button"
                  >
                    Probar otra propuesta
                  </button>
                )}
              </div>
            </div>
          )}
          {errorPropuesta && (
            <p className="mt-2 rounded-xl bg-rose-50 p-3 text-[13px] leading-5 text-rose-600">
              {errorPropuesta}
            </p>
          )}
        </section>
      )}
    </Pantalla>
  );
}

function BarraPestanas({
  actual,
  onCambiar,
}: {
  actual: Pestana;
  onCambiar: (p: Pestana) => void;
}) {
  const pestanas = [
    { id: "inicio" as const, texto: "Inicio", icono: House },
    { id: "propuestas" as const, texto: "Propuestas", icono: Inbox },
  ];
  return (
    <nav
      aria-label="Secciones"
      className="grid grid-cols-2 rounded-full bg-white p-1.5 shadow-[0_4px_16px_rgba(15,23,42,0.10)]"
    >
      {pestanas.map(({ id, texto, icono: Icono }) => {
        const activa = actual === id;
        return (
          <button
            key={id}
            type="button"
            aria-current={activa ? "page" : undefined}
            onClick={() => onCambiar(id)}
            className={`flex h-12 items-center justify-center gap-2 rounded-full text-sm font-semibold ${activa ? "bg-violeta text-white" : "text-slate-500"}`}
          >
            <Icono className="h-5 w-5" />
            {texto}
          </button>
        );
      })}
    </nav>
  );
}
