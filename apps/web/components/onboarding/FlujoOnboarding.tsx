"use client";

import { Check, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { describirRegla, resumirPerfil, valorRegla } from "@/app/(onboarding)/_lib/reglas";
import type { BorradorReglas, Dilema, Regla, RespuestaDilema } from "@/lib/contrato/types";

import { type Simulacion, cargarDilemas, cargarReglasActivas, confirmarReglas, proponerReglas, simular } from "./api";
import { BotonPanico } from "@/components/control/BotonPanico";
import { MenuPrincipal } from "@/components/control/MenuPrincipal";
import { HojaRegla } from "./HojaRegla";
import { PasoDilema } from "./PasoDilema";
import { Simulador } from "./Simulador";
import { BotonPrincipal, ICONO_REGLA, IconoCirculo, InfoTip, Pantalla, Titulo } from "./ui";

type Etapa = "dilemas" | "reglas" | "simulador" | "listo";
const RUTA_ETAPA = {
  dilemas: "/onboarding?ver=preguntas",
  reglas: "/onboarding",
  simulador: "/onboarding?ver=simulador",
} as const;
const CLAVE_RESPUESTAS = "belo-onboarding-respuestas";

/**
 * Sin `inicio`, empieza por los dilemas. Con reglas activas guardadas:
 * `inicio="reglas"` abre "Tus reglas" con esos valores para editarlas y
 * `inicio="simulador"` abre directo los resultados de los 90 días.
 */
export function FlujoOnboarding({ inicio }: { inicio?: "reglas" | "simulador" } = {}) {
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
  const [preparando, setPreparando] = useState(inicio !== undefined);
  const [desdeActivas, setDesdeActivas] = useState(false);
  const huellaSimulada = useRef("");
  const avanzando = useRef(false);
  const router = useRouter();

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
    if (!inicio) return;
    // Sin reglas activas no hay nada que editar ni simular: se empieza por los dilemas.
    cargarReglasActivas()
      .then(async (activas) => {
        if (activas.length === 0) return;
        setDesdeActivas(true);
        setBorrador({ reglas: activas, explicaciones: [] });
        setReglas(activas);
        if (inicio === "simulador") await correrSimulacion(activas);
        else setEtapa("reglas");
      })
      .finally(() => setPreparando(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inicio]);

  useEffect(() => {
    if (Object.keys(respuestas).length > 0) sessionStorage.setItem(CLAVE_RESPUESTAS, JSON.stringify(respuestas));
  }, [respuestas]);

  useEffect(() => {
    if (window.scrollY) window.scrollTo({ top: 0 });
  }, [etapa, paso]);

  const salidaInicial = inicio ? "/panel" : "/";
  const menu = (
    <MenuPrincipal
      actual="configuracion"
      onSeccion={(destino) => {
        if (destino !== "configuracion" || !borrador) return false;
        if (!cargando) abrirEtapa("reglas");
        return true;
      }}
    />
  );

  if (!dilemas || preparando) return <Pantalla flujo menu={menu}><p role="status" className="pt-10 text-center text-slate-500">Cargando…</p></Pantalla>;

  const huella = JSON.stringify(reglas.map((r) => [r.id, r.parametros]));
  const reglaEditada = reglas.find((r) => r.id === editando) ?? null;
  // La explicación del borrador nombra el valor original: si lo cambiaste, ya no aplica.
  const original = borrador?.reglas.find((r) => r.id === editando);
  const porque =
    reglaEditada && original && JSON.stringify(original.parametros) === JSON.stringify(reglaEditada.parametros)
      ? borrador?.explicaciones.find((e) => e.reglaId === reglaEditada.id)?.texto
      : undefined;

  // Cambiar de sección conserva los ajustes en curso. Un enlace abierto desde afuera
  // sigue inicializándose con las reglas confirmadas a través de la página de Next.
  function abrirEtapa(siguiente: keyof typeof RUTA_ETAPA) {
    setEtapa(siguiente);
    const ruta = RUTA_ETAPA[siguiente];
    if (window.location.pathname + window.location.search !== ruta) {
      window.history.replaceState(null, "", ruta);
    }
  }

  async function irAReglas(respuestasFinales: Record<string, string>) {
    setCargando("proponer");
    setError(null);
    try {
      const lista: RespuestaDilema[] = dilemas!.map((d) => ({ dilemaId: d.id, opcionId: respuestasFinales[d.id] }));
      const resultado = await proponerReglas(lista, dilemas!);
      setBorrador(resultado);
      setReglas(resultado.reglas);
      abrirEtapa("reglas");
    } catch {
      setError("No se pudo preparar el borrador. Volvé a intentar.");
    } finally {
      avanzando.current = false;
      setCargando(null);
    }
  }

  async function correrSimulacion(actuales: Regla[] = reglas) {
    setCargando("simular");
    setError(null);
    try {
      const nueva = await simular(actuales);
      setAnterior(simulacion);
      setSimulacion(nueva);
      huellaSimulada.current = JSON.stringify(actuales.map((r) => [r.id, r.parametros]));
      abrirEtapa("simulador");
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
      const activas = await confirmarReglas(reglas);
      setReglas(activas);
      setBorrador({ reglas: activas, explicaciones: [] });
      setDesdeActivas(true);
      sessionStorage.removeItem(CLAVE_RESPUESTAS);
      setEtapa("listo");
    } catch {
      setError("No se pudo activar. No cambió nada, probá de nuevo.");
    } finally {
      setCargando(null);
    }
  }

  function elegir(opcionId: string) {
    if (avanzando.current) return;
    avanzando.current = true;
    const nuevas = { ...respuestas, [dilemas![paso].id]: opcionId };
    setRespuestas(nuevas);
    if (paso === dilemas!.length - 1) {
      void irAReglas(nuevas);
      return;
    }
    setTimeout(() => {
      avanzando.current = false;
      setPaso(paso + 1);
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
        flujo
        menu={menu}
        textoAtras={paso > 0 ? "Pregunta anterior" : inicio ? "Volver al panel" : "Volver a la presentación"}
        onAtras={cargando ? undefined : () => {
          if (avanzando.current) return;
          if (paso > 0) setPaso(paso - 1);
          else router.push(salidaInicial);
        }}
        pasos={{ actual: paso + 1, total: dilemas.length }}
        pie={
          // Tocar una opción ya avanza; el botón sirve para seguir con la que está marcada.
          <BotonPrincipal onClick={() => elegir(respuestas[dilemas[paso].id])} disabled={cargando !== null}>
            {cargando === "proponer" ? "Armando tus reglas…" : paso < dilemas.length - 1 ? "Continuar" : "Ver mis reglas"}
          </BotonPrincipal>
        }
      >
        {inicio === "simulador" && paso === 0 && !borrador && (
          <p className="mb-4 text-sm font-medium text-violeta">Primero elegí las reglas que querés probar.</p>
        )}
        <PasoDilema dilema={dilemas[paso]} opcionElegida={respuestas[dilemas[paso].id]} onElegir={elegir} deshabilitado={cargando === "proponer"} />
        {error && <Aviso>{error}</Aviso>}
      </Pantalla>
    );
  }

  if (etapa === "reglas") {
    return (
      <Pantalla
        flujo
        menu={menu}
        textoAtras="Volver a las preguntas"
        onAtras={desdeActivas ? undefined : () => {
          abrirEtapa("dilemas");
          setPaso(dilemas.length - 1);
        }}
        pie={
          <BotonPrincipal onClick={() => correrSimulacion()} disabled={cargando !== null}>
            {cargando === "simular" ? "Probando…" : "Probar con mis pagos"}
          </BotonPrincipal>
        }
      >
        <div className="md:mb-6 md:rounded-3xl md:bg-violeta-50 md:px-7 md:py-6 md:[&_h1]:text-4xl md:[&>div]:mb-0">
          <Titulo titulo="Tus reglas" bajada={desdeActivas && JSON.stringify(reglas) === JSON.stringify(borrador?.reglas) ? "Están activas. Tocá una para cambiarla." : "Probá tus cambios antes de activarlos."} />
        </div>
        <ul className="grid gap-2 md:grid-cols-2 md:gap-3">
          {reglas.map((regla) => (
            <li key={regla.id}>
              <FilaRegla regla={regla} onTocar={() => setEditando(regla.id)} />
            </li>
          ))}
        </ul>
        {reglas.length === 0 && <p className="rounded-2xl bg-white p-4 text-sm text-slate-500">Todavía no hay reglas en esta configuración.</p>}
        {borrador && reglas.length < borrador.reglas.length && (
          <button type="button" onClick={() => setReglas(borrador.reglas)} className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-violeta hover:underline">
            Recuperar las que quitaste
          </button>
        )}
        {desdeActivas && (
          <button
            type="button"
            onClick={() => { setDesdeActivas(false); setPaso(0); abrirEtapa("dilemas"); }}
            className="mt-4 block min-h-11 text-sm font-semibold text-violeta"
          >
            Volver a responder las preguntas
          </button>
        )}
        {desdeActivas && (
          <section aria-labelledby="pausa-titulo" className="mt-8">
            <h2 id="pausa-titulo" className="mb-2 text-sm font-semibold text-slate-500">Pausa de emergencia</h2>
            <BotonPanico />
          </section>
        )}
        {error && <Aviso>{error}</Aviso>}
        {hoja}
      </Pantalla>
    );
  }

  if (etapa === "simulador" && simulacion) {
    return (
      <Pantalla
        flujo
        menu={menu}
        textoAtras="Volver a mis reglas"
        onAtras={() => abrirEtapa("reglas")}
        pie={
          <BotonPrincipal onClick={activar} disabled={cargando !== null}>
            {cargando === "confirmar" ? "Activando…" : cargando === "simular" ? "Probando…" : "Activar reglas"}
          </BotonPrincipal>
        }
      >
        <div className="md:[&_h1]:text-4xl">
          <Titulo
            titulo="Así habría actuado"
            bajada="Tus reglas sobre 90 días de pagos simulados."
            info={
              <InfoTip etiqueta="Cómo funciona la simulación" titulo="Cómo funciona la simulación">
                <span className="block space-y-1.5">
                  <span className="block">Aplicamos estas reglas a 90 días de pagos simulados para mostrarte qué habría pasado con cada pago.</span>
                  <span className="block">Los pagos quedan agrupados en <b className="font-semibold text-white">Pago directo</b>, <b className="font-semibold text-white">Te pregunto</b> o <b className="font-semibold text-white">No pago</b>. Ahí ves qué regla explica el resultado.</span>
                  <span className="block">Si tocás una regla y cambiás su límite, los números se recalculan y ves tachado cómo estaban antes.</span>
                  <span className="block text-slate-300">Sirve para ajustar tus reglas antes de activarlas. No garantiza lo que pase después.</span>
                </span>
              </InfoTip>
            }
          />
        </div>
        <div aria-busy={cargando === "simular"} className={cargando === "simular" ? "opacity-60" : undefined}>
          <Simulador
            resultado={simulacion.resultado}
            anterior={anterior?.resultado}
            reglas={reglas}
            onEditar={setEditando}
            ocupado={cargando !== null}
          />
        </div>
        {error && <Aviso>{error}</Aviso>}
        {hoja}
      </Pantalla>
    );
  }

  return (
    <Pantalla flujo menu={menu} pie={<Link href="/panel" className="grid h-14 w-full place-items-center rounded-full bg-violeta font-semibold text-white hover:bg-violeta-700">Ir al inicio</Link>}>
      <div className="md:grid md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] md:items-start md:gap-8">
        <div className="flex flex-col items-center pt-10 text-center md:rounded-3xl md:bg-menta-50 md:p-8">
          <span className="grid h-20 w-20 place-items-center rounded-full bg-violeta text-white shadow-lg shadow-violeta/20">
            <Check aria-hidden="true" className="h-10 w-10" strokeWidth={3} />
          </span>
          <h1 className="mt-6 text-[26px] font-bold text-slate-900 md:text-4xl">¡Listo!</h1>
          <p className="mt-3 max-w-xs text-lg font-semibold leading-snug text-violeta">{resumirPerfil(reglas)}</p>
          <p className="mt-2 text-[15px] text-slate-600">{reglas.length} {reglas.length === 1 ? "regla activa" : "reglas activas"}. Los movimientos reales igual los confirmás en Belo.</p>
        </div>
        <ul aria-label="Reglas activadas" className="mt-8 grid gap-2 md:mt-0">
          {reglas.map((regla) => (
            <li key={regla.id}><FilaRegla regla={regla} /></li>
          ))}
        </ul>
      </div>
    </Pantalla>
  );
}

function FilaRegla({ regla, onTocar }: { regla: Regla; onTocar?: () => void }) {
  const { titulo, detalle: completo, efecto } = describirRegla(regla);
  // Con el valor a la derecha, el subtítulo solo dice qué hace.
  const detalle = onTocar ? (efecto === "frena" ? "No lo pago" : "Te pregunto") : completo;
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
    <button type="button" onClick={onTocar} className={`${clase} transition hover:bg-violeta-50 active:scale-[0.99]`}>
      {contenido}
    </button>
  ) : (
    <div className={clase}>{contenido}</div>
  );
}

function Aviso({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{children}</p>;
}
