"use client";

import { Check, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { describirRegla, resumirPerfil, valorRegla } from "@/app/(onboarding)/_lib/reglas";
import type { BorradorReglas, Dilema, Regla, RespuestaDilema } from "@/lib/contrato/types";

import { type Simulacion, cargarDilemas, confirmarReglas, proponerReglas, simular } from "./api";
import { HojaRegla } from "./HojaRegla";
import { PasoDilema } from "./PasoDilema";
import { Simulador } from "./Simulador";
import { BotonPrincipal, ICONO_REGLA, IconoCirculo, Pantalla, Titulo } from "./ui";

type Etapa = "dilemas" | "reglas" | "simulador" | "listo";
const CLAVE_RESPUESTAS = "belo-onboarding-respuestas";

export function FlujoOnboarding() {
  const [dilemas, setDilemas] = useState<Dilema[] | null>(null);
  const [paso, setPaso] = useState(0);
  const [respuestas, setRespuestas] = useState<Record<string, string>>({});
  const [etapa, setEtapa] = useState<Etapa>("dilemas");
  const [borrador, setBorrador] = useState<BorradorReglas | null>(null);
  const [reglas, setReglas] = useState<Regla[]>([]);
  const [simulacion, setSimulacion] = useState<Simulacion | null>(null);
  const [anterior, setAnterior] = useState<Simulacion | null>(null);
  const [editando, setEditando] = useState<string | null>(null);
  const [cargando, setCargando] = useState<null | "proponer" | "simular" | "confirmar">(null);
  const [error, setError] = useState<string | null>(null);
  const huellaSimulada = useRef("");
  const avanzando = useRef(false);

  useEffect(() => {
    cargarDilemas().then((lista) => {
      const ordenados = [...lista].sort((a, b) => a.orden - b.orden);
      setDilemas(ordenados);
      // Las respuestas solo viven en esta pestaña: nada se activa sin confirmar.
      const guardadas = JSON.parse(sessionStorage.getItem(CLAVE_RESPUESTAS) ?? "{}") as Record<string, string>;
      setRespuestas(Object.fromEntries(ordenados.map((d) => [d.id, guardadas[d.id] ?? d.opciones[0].id])));
    });
  }, []);

  useEffect(() => {
    if (Object.keys(respuestas).length > 0) sessionStorage.setItem(CLAVE_RESPUESTAS, JSON.stringify(respuestas));
  }, [respuestas]);

  if (!dilemas) return <Pantalla><p className="pt-10 text-center text-slate-400">Cargando…</p></Pantalla>;

  const huella = JSON.stringify(reglas.map((r) => [r.id, r.parametros]));
  const reglaEditada = reglas.find((r) => r.id === editando) ?? null;
  // La explicación del borrador nombra el valor original: si lo cambiaste, ya no aplica.
  const original = borrador?.reglas.find((r) => r.id === editando);
  const porque =
    reglaEditada && original && JSON.stringify(original.parametros) === JSON.stringify(reglaEditada.parametros)
      ? borrador?.explicaciones.find((e) => e.reglaId === reglaEditada.id)?.texto
      : undefined;

  async function irAReglas(respuestasFinales: Record<string, string>) {
    setCargando("proponer");
    const lista: RespuestaDilema[] = dilemas!.map((d) => ({ dilemaId: d.id, opcionId: respuestasFinales[d.id] }));
    const resultado = await proponerReglas(lista, dilemas!);
    setBorrador(resultado);
    setReglas(resultado.reglas);
    setCargando(null);
    setEtapa("reglas");
  }

  async function correrSimulacion(actuales: Regla[] = reglas) {
    setCargando("simular");
    setError(null);
    try {
      const nueva = await simular(actuales);
      setAnterior(simulacion);
      setSimulacion(nueva);
      huellaSimulada.current = JSON.stringify(actuales.map((r) => [r.id, r.parametros]));
      setEtapa("simulador");
    } catch {
      setError("No pude simular. Probá de nuevo.");
    } finally {
      setCargando(null);
    }
  }

  async function activar() {
    setCargando("confirmar");
    setError(null);
    try {
      await confirmarReglas(reglas);
      sessionStorage.removeItem(CLAVE_RESPUESTAS);
      setEtapa("listo");
    } catch {
      setError("No se pudo activar. No cambió nada, probá de nuevo.");
    } finally {
      setCargando(null);
    }
  }

  function elegir(opcionId: string) {
    const dilema = dilemas![paso];
    const nuevas = { ...respuestas, [dilema.id]: opcionId };
    setRespuestas(nuevas);
    // Un toque elige y avanza, como en la app. El candado evita saltar dos pasos con doble toque.
    if (avanzando.current) return;
    avanzando.current = true;
    setTimeout(() => {
      avanzando.current = false;
      if (paso < dilemas!.length - 1) setPaso(paso + 1);
      else irAReglas(nuevas);
    }, 220);
  }

  function cerrarHoja() {
    setEditando(null);
    if (etapa === "simulador" && huella !== huellaSimulada.current) correrSimulacion();
  }

  const hoja = (
    <HojaRegla
      regla={reglaEditada}
      porque={porque}
      onCambiar={(nueva) => setReglas((actuales) => actuales.map((r) => (r.id === nueva.id ? nueva : r)))}
      onQuitar={(quitada) => {
        const restantes = reglas.filter((r) => r.id !== quitada.id);
        setReglas(restantes);
        setEditando(null);
        if (etapa === "simulador") correrSimulacion(restantes);
      }}
      onCerrar={cerrarHoja}
    />
  );

  if (etapa === "dilemas") {
    return (
      <Pantalla
        onAtras={paso > 0 ? () => setPaso(paso - 1) : undefined}
        pasos={{ actual: paso + 1, total: dilemas.length }}
        pie={
          // Tocar una opción ya avanza; el botón sirve para seguir con la que está marcada.
          <BotonPrincipal onClick={() => elegir(respuestas[dilemas[paso].id])} disabled={cargando !== null}>
            {cargando === "proponer" ? "Armando tus reglas…" : paso < dilemas.length - 1 ? "Continuar" : "Ver mis reglas"}
          </BotonPrincipal>
        }
      >
        <PasoDilema dilema={dilemas[paso]} opcionElegida={respuestas[dilemas[paso].id]} onElegir={elegir} />
      </Pantalla>
    );
  }

  if (etapa === "reglas") {
    return (
      <Pantalla
        onAtras={() => { setEtapa("dilemas"); setPaso(dilemas.length - 1); }}
        pie={
          <BotonPrincipal onClick={() => correrSimulacion()} disabled={cargando !== null}>
            {cargando === "simular" ? "Probando…" : "Probar con mis pagos"}
          </BotonPrincipal>
        }
      >
        <Titulo titulo="Tus reglas" bajada="Tocá una para cambiarla." />
        <ul className="flex flex-col gap-2">
          {reglas.map((regla) => (
            <li key={regla.id}>
              <FilaRegla regla={regla} onTocar={() => setEditando(regla.id)} />
            </li>
          ))}
        </ul>
        {reglas.length === 0 && <p className="rounded-2xl bg-white p-4 text-sm text-slate-500">Sin reglas: todo te lo voy a preguntar.</p>}
        {borrador && reglas.length < borrador.reglas.length && (
          <button type="button" onClick={() => setReglas(borrador.reglas)} className="mt-4 text-sm font-semibold text-violeta">
            Recuperar las que quitaste
          </button>
        )}
        {error && <Aviso>{error}</Aviso>}
        {hoja}
      </Pantalla>
    );
  }

  if (etapa === "simulador" && simulacion) {
    return (
      <Pantalla
        onAtras={() => setEtapa("reglas")}
        pie={
          <BotonPrincipal onClick={activar} disabled={cargando !== null}>
            {cargando === "confirmar" ? "Activando…" : cargando === "simular" ? "Probando…" : "Activar reglas"}
          </BotonPrincipal>
        }
      >
        <Titulo
          titulo="Así habría actuado"
          bajada="Tus últimos 90 días, sin mover plata."
          extra={simulacion.deEjemplo && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">Ejemplo</span>}
        />

        <div className="-mx-5 mb-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
          {reglas.map((regla) => {
            const Icono = ICONO_REGLA[regla.tipo];
            return (
              <button
                key={regla.id}
                type="button"
                onClick={() => setEditando(regla.id)}
                className="flex shrink-0 items-center gap-1.5 rounded-full bg-white py-2 pl-2.5 pr-3.5 text-sm shadow-[0_1px_3px_rgba(15,23,42,0.08)] active:scale-95"
              >
                <Icono className="h-4 w-4 text-violeta" />
                <span className="text-slate-500">{describirRegla(regla).titulo}</span>
                <span className="font-semibold text-slate-900">{valorRegla(regla)}</span>
              </button>
            );
          })}
        </div>

        <div className={cargando === "simular" ? "opacity-50 transition-opacity" : "transition-opacity"}>
          <Simulador resultado={simulacion.resultado} anterior={anterior?.resultado} reglas={reglas} />
        </div>
        {error && <Aviso>{error}</Aviso>}
        {hoja}
      </Pantalla>
    );
  }

  return (
    <Pantalla pie={<Link href="/" className="grid h-14 w-full place-items-center rounded-full bg-violeta font-semibold text-white">Ir al inicio</Link>}>
      <div className="flex flex-col items-center pt-10 text-center">
        <span className="grid h-20 w-20 place-items-center rounded-full bg-violeta text-white shadow-lg shadow-violeta/30">
          <Check className="h-10 w-10" strokeWidth={3} />
        </span>
        <h1 className="mt-6 text-[26px] font-bold text-slate-900">¡Listo!</h1>
        <p className="mt-3 max-w-xs text-lg font-semibold leading-snug text-violeta">{resumirPerfil(reglas)}</p>
        <p className="mt-2 text-[15px] text-slate-500">{reglas.length} {reglas.length === 1 ? "regla activa" : "reglas activas"}. Los movimientos reales igual los confirmás en Belo.</p>
      </div>
      <ul className="mt-8 flex flex-col gap-2">
        {reglas.map((regla) => (
          <li key={regla.id}>
            <FilaRegla regla={regla} />
          </li>
        ))}
      </ul>
    </Pantalla>
  );
}

function FilaRegla({ regla, onTocar }: { regla: Regla; onTocar?: () => void }) {
  const { titulo, detalle: completo, efecto } = describirRegla(regla);
  // Con el valor a la derecha, el subtítulo solo dice qué hace.
  const detalle = onTocar ? (efecto === "frena" ? "Lo freno" : "Te pregunto") : completo;
  const contenido = (
    <>
      <IconoCirculo icono={ICONO_REGLA[regla.tipo]} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-slate-900">{titulo}</span>
        <span className="block text-[13px] text-slate-500">{detalle}</span>
      </span>
      {onTocar && (
        <>
          <span className="shrink-0 text-[15px] font-bold text-violeta">{valorRegla(regla)}</span>
          <ChevronRight className="h-5 w-5 shrink-0 text-violeta" />
        </>
      )}
    </>
  );
  const clase = "flex w-full items-center gap-3 rounded-2xl bg-white p-4 text-left shadow-[0_1px_3px_rgba(15,23,42,0.06)]";
  return onTocar ? (
    <button type="button" onClick={onTocar} className={`${clase} active:scale-[0.99]`}>
      {contenido}
    </button>
  ) : (
    <div className={clase}>{contenido}</div>
  );
}

function Aviso({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{children}</p>;
}
