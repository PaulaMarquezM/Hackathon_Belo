"use client";

import Link from "next/link";
import { Check, CircleHelp, Hand, ShieldCheck, X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { IconoCirculo } from "@/components/onboarding/ui";

/** Se guarda en el navegador: la guía sale una sola vez por persona (y se puede repetir a mano). */
export const CLAVE_GUIA = "belo-guia-inicio:v1";

type Paso = {
  /** Selector CSS del elemento que se ilumina (el primero visible). Sin ancla, hoja centrada. */
  ancla?: string;
  titulo: string;
  texto: string;
};

const PASOS: Paso[] = [
  {
    titulo: "Tu plata, con tus reglas",
    texto: "La IA te propone qué hacer, tus reglas deciden y vos confirmás. Sin tu OK no se mueve nada.",
  },
  {
    ancla: '[data-guia="resumen"]',
    titulo: "Tus reglas trabajando",
    texto: "Lo que tus reglas frenaron o te preguntan este mes, con el porqué de cada cobro.",
  },
  {
    ancla: 'section[aria-labelledby="chat-title"]',
    titulo: "Preguntale a tu analista",
    texto: "Preguntá con tus palabras. Responde con tus movimientos reales, sin inventar números.",
  },
  {
    // En celular es el botón ☰; en compu, el menú lateral.
    ancla: '[aria-label="Abrir menú"], nav[aria-label="Secciones"]',
    titulo: "Todo está en el menú",
    texto: "Tus propuestas, tus recibos y el Modo ataque, donde podés intentar engañar a tu agente.",
  },
  {
    titulo: "Empezá por tus reglas",
    texto: "Seis preguntas, menos de un minuto. Después las probás con tus últimos 90 días, sin mover plata.",
  },
];

type Caja = { top: number; left: number; width: number; height: number };
const MARGEN = 8;

/** El primer elemento visible que cumple el selector (en celular y en compu cambia qué se ve). */
function buscarAncla(ancla: string) {
  return [...document.querySelectorAll<HTMLElement>(ancla)].find((el) => el.getClientRects().length > 0) ?? null;
}

export function marcarGuiaVista() {
  try {
    localStorage.setItem(CLAVE_GUIA, "vista");
  } catch {
    // Sin almacenamiento (modo privado): la guía puede volver a salir, no rompe nada.
  }
}

export function guiaYaVista() {
  try {
    return localStorage.getItem(CLAVE_GUIA) === "vista";
  } catch {
    return true;
  }
}

export function GuiaInicio({ abierta, onCerrar }: { abierta: boolean; onCerrar: () => void }) {
  const [indice, setIndice] = useState(0);
  const [caja, setCaja] = useState<Caja | null>(null);
  const [alto, setAlto] = useState(0);
  const principal = useRef<HTMLButtonElement>(null);
  const principalFinal = useRef<HTMLAnchorElement>(null);
  const paso = PASOS[indice];
  const ultimo = indice === PASOS.length - 1;

  const cerrar = useCallback(() => {
    marcarGuiaVista();
    setIndice(0);
    onCerrar();
  }, [onCerrar]);

  const medir = useCallback(() => {
    setAlto(window.innerHeight);
    if (!paso.ancla) return setCaja(null);
    const el = buscarAncla(paso.ancla);
    if (!el) return setCaja(null);
    const r = el.getBoundingClientRect();
    setCaja({ top: r.top - MARGEN, left: r.left - MARGEN, width: r.width + MARGEN * 2, height: r.height + MARGEN * 2 });
  }, [paso.ancla]);

  // Al cambiar de paso, lleva el elemento a la vista y lo mide.
  useLayoutEffect(() => {
    if (!abierta) return;
    const el = paso.ancla ? buscarAncla(paso.ancla) : null;
    const reducir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (el) {
      const r = el.getBoundingClientRect();
      // Los elementos altos (el resumen) se alinean arriba para dejar lugar al globo debajo.
      el.scrollIntoView({ block: r.height > window.innerHeight * 0.45 ? "start" : "center", behavior: reducir ? "auto" : "smooth" });
    }
    medir();
    const t = window.setTimeout(medir, reducir ? 0 : 380);
    return () => window.clearTimeout(t);
  }, [abierta, paso.ancla, medir]);

  useEffect(() => {
    if (!abierta) return;
    const alCambiar = () => medir();
    window.addEventListener("resize", alCambiar);
    window.addEventListener("scroll", alCambiar, { passive: true });
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape") cerrar();
      if (e.key === "ArrowRight" && !ultimo) setIndice((i) => i + 1);
      if (e.key === "ArrowLeft" && indice > 0) setIndice((i) => i - 1);
    };
    window.addEventListener("keydown", alTeclear);
    return () => {
      window.removeEventListener("resize", alCambiar);
      window.removeEventListener("scroll", alCambiar);
      window.removeEventListener("keydown", alTeclear);
    };
  }, [abierta, medir, cerrar, ultimo, indice]);

  useEffect(() => {
    if (abierta) (principal.current ?? principalFinal.current)?.focus({ preventScroll: true });
  }, [abierta, indice]);

  if (!abierta) return null;

  // El globo va debajo del elemento si entra, si no arriba, y si tampoco, al pie de la pantalla.
  const ALTO_GLOBO = 220;
  const abajoLibre = caja ? alto - (caja.top + caja.height) : 0;
  const arribaLibre = caja ? caja.top : 0;
  const posGlobo: React.CSSProperties =
    caja && abajoLibre >= ALTO_GLOBO + 24
      ? { top: caja.top + caja.height + 12 }
      : caja && arribaLibre >= ALTO_GLOBO + 24
        ? { bottom: alto - caja.top + 12 }
        : { bottom: "max(20px, env(safe-area-inset-bottom))" };

  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-labelledby="guia-titulo" aria-describedby="guia-texto">
      {/* Velo con un hueco sobre el elemento real; sin ancla, velo completo. */}
      {caja ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-[22px] ring-2 ring-white/90 transition-[top,left,width,height] duration-300 ease-out motion-reduce:transition-none"
          style={{ ...caja, boxShadow: "0 0 0 9999px rgba(20, 8, 52, 0.62)" }}
        />
      ) : (
        <div aria-hidden="true" className="absolute inset-0 bg-[rgba(20,8,52,0.62)] animate-[aparecer_150ms_ease-out]" />
      )}
      {/* Bloquea toques fuera del globo para que la guía no se pierda a mitad de camino. */}
      <div aria-hidden="true" className="absolute inset-0" />

      <div className="absolute inset-x-0 mx-auto w-full max-w-md px-4" style={posGlobo}>
        <div className="rounded-[24px] bg-white p-5 shadow-[0_24px_48px_-16px_rgba(20,8,52,0.55)] animate-[aparecer_180ms_ease-out]">
          <div className="flex items-start gap-3">
            {!paso.ancla && <IconoCirculo icono={ShieldCheck} />}
            <div className="min-w-0 flex-1">
              <h2 id="guia-titulo" className="text-[17px] font-bold leading-snug text-slate-900">{paso.titulo}</h2>
              <p id="guia-texto" className="mt-1 text-[14px] leading-5 text-slate-600">{paso.texto}</p>
            </div>
            <button
              type="button"
              onClick={cerrar}
              aria-label="Cerrar la guía"
              className="-mr-2 -mt-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {indice === 0 && (
            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Las tres decisiones de tus reglas">
              <li className="inline-flex items-center gap-1.5 rounded-full bg-menta-50 px-3 py-1.5 text-[13px] font-semibold text-menta-800"><Check className="h-4 w-4" />Pago directo</li>
              <li className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-[13px] font-semibold text-amber-700"><CircleHelp className="h-4 w-4" />Te pregunto</li>
              <li className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1.5 text-[13px] font-semibold text-rose-700"><Hand className="h-4 w-4" />No pago</li>
            </ul>
          )}

          <div className="mt-5 flex items-center gap-3">
            <div className="flex flex-1 gap-1" role="progressbar" aria-label="Avance de la guía" aria-valuemin={1} aria-valuemax={PASOS.length} aria-valuenow={indice + 1}>
              {PASOS.map((p, i) => (
                <span key={p.titulo} className={`h-1 w-5 rounded-full transition-colors ${i <= indice ? "bg-violeta" : "bg-slate-200"}`} />
              ))}
            </div>
            {indice > 0 && (
              <button type="button" onClick={() => setIndice(indice - 1)} className="min-h-11 rounded-full px-3 text-sm font-semibold text-violeta hover:bg-violeta-50">
                Atrás
              </button>
            )}
            {ultimo ? (
              <Link
                ref={principalFinal}
                href="/onboarding"
                onClick={marcarGuiaVista}
                className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-violeta px-5 text-sm font-semibold text-white shadow-lg shadow-violeta/20 active:scale-[0.98]"
              >
                Configurar reglas
              </Link>
            ) : (
              <button
                ref={principal}
                type="button"
                onClick={() => setIndice(indice + 1)}
                className="min-h-11 rounded-full bg-violeta px-5 text-sm font-semibold text-white shadow-lg shadow-violeta/20 active:scale-[0.98]"
              >
                {indice === 0 ? "Empezar" : "Siguiente"}
              </button>
            )}
          </div>
          {indice === 0 && (
            <button type="button" onClick={cerrar} className="mt-2 min-h-11 w-full text-center text-sm font-semibold text-slate-500 hover:text-slate-700">
              Ya sé cómo funciona
            </button>
          )}
          {ultimo && (
            <button type="button" onClick={cerrar} className="mt-2 min-h-11 w-full text-center text-sm font-semibold text-slate-500 hover:text-slate-700">
              Ver por mi cuenta
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
