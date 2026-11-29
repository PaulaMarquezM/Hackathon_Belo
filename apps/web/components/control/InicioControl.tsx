"use client";

import Link from "next/link";
import { CircleHelp, MessageCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import type { DatosOperativos } from "@belo/agentes/calculos";
import { BeloEstado } from "@/components/control/BeloEstado";
import { GuiaInicio, guiaYaVista } from "@/components/control/GuiaInicio";
import { BotonPanico } from "@/components/control/BotonPanico";
import { ConfianzaSugerencias } from "@/components/control/ConfianzaSugerencias";
import type { SugerenciaConfianza } from "@/lib/confianza";
import type { ComercioDeConfianza } from "@/lib/contrato/types";
import { MenuPrincipal } from "@/components/control/MenuPrincipal";
import { PropuestaCard } from "@/components/control/PropuestaCard";
import { Chat } from "@/components/operaciones/Chat";
import { Resumen } from "@/components/operaciones/Resumen";
import { IconoCirculo, Pantalla, Titulo } from "@/components/onboarding/ui";
import type { Decision, Propuesta } from "@/lib/contrato/types";

type Pestana = "inicio" | "propuestas";

export function InicioControl({
  propuestaInicial,
  decisionInicial,
  datos,
  pestanaInicial = "inicio",
  modoDemo = false,
  pausa = { pausado: false, desde: null },
  sugerenciasConfianza = [],
  confiables = [],
}: {
  /** Botón de pánico: si el agente está pausado, todo queda en No pago. */
  pausa?: { pausado: boolean; desde: string | null };
  sugerenciasConfianza?: SugerenciaConfianza[];
  confiables?: ComercioDeConfianza[];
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
  const [guiaAbierta, setGuiaAbierta] = useState(false);

  // La guía de primeros pasos sale una sola vez; después se repite desde "Ver la guía de nuevo".
  useEffect(() => {
    if (pestanaInicial === "inicio" && !window.location.hash && !guiaYaVista()) setGuiaAbierta(true);
  }, [pestanaInicial]);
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
    >
      <GuiaInicio abierta={guiaAbierta} onCerrar={() => setGuiaAbierta(false)} />
      {pestana === "inicio" ? (
        <>
          <Titulo
            bajada="Tus permisos y operaciones, en un solo lugar."
            titulo="Hola, ¿qué querés revisar?"
          />
          <div className="lg:max-w-xl">
            <BotonPanico pausado={pausa.pausado} desde={pausa.desde} soloSiPausado />
          </div>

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
                    className="scroll-mt-20 text-[15px] font-semibold text-slate-900"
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

          <button
            className="mx-auto mt-4 flex min-h-11 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold text-violeta transition-opacity active:opacity-60 [@media(hover:hover)]:hover:bg-violeta-50"
            onClick={() => setGuiaAbierta(true)}
            type="button"
          >
            <CircleHelp className="h-4 w-4" aria-hidden="true" />
            Ver la guía de nuevo
          </button>

        </>
      ) : (
        <section aria-label="Propuestas">
          <Titulo
            titulo="Propuestas"
            bajada="Lo que te propongo hacer con tu plata. Nada se mueve sin tu OK."
          />
          <BotonPanico pausado={pausa.pausado} desde={pausa.desde} soloSiPausado />
          {/* En compu: la propuesta a la izquierda y los permisos a la derecha. */}
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
          <div>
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
          </div>
          {!datos.problemaHistorial && (
            <div className="lg:[&>section]:mt-0">
              <ConfianzaSugerencias confiables={confiables} sugerencias={sugerenciasConfianza} />
            </div>
          )}
          </div>
        </section>
      )}
    </Pantalla>
  );
}
