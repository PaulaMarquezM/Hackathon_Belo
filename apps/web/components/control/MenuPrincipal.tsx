"use client";

import Link from "next/link";
import {
  House,
  Inbox,
  Menu,
  ReceiptText,
  Send,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type SeccionMenu =
  "inicio" | "propuestas" | "ordenar" | "recibos" | "ataque" | "configuracion";

const SECCIONES: Array<{
  id: SeccionMenu;
  texto: string;
  bajada: string;
  href: string;
  icono: typeof House;
}> = [
  {
    id: "inicio",
    texto: "Inicio",
    bajada: "Tu resumen y el chat",
    href: "/panel",
    icono: House,
  },
  {
    id: "propuestas",
    texto: "Propuestas",
    bajada: "Lo que te propongo hacer con tu plata",
    href: "/panel?ver=propuestas",
    icono: Inbox,
  },
  {
    id: "ordenar",
    texto: "Ordenale a tu agente",
    bajada: "Pedile algo y mirá si lo hace",
    href: "/ordenar",
    icono: Send,
  },
  {
    id: "recibos",
    texto: "Recibos",
    bajada: "Qué pasó con cada operación",
    href: "/control",
    icono: ReceiptText,
  },
  {
    id: "configuracion",
    texto: "Configuración",
    bajada: "Mirá y cambiá tus reglas",
    href: "/onboarding",
    icono: SlidersHorizontal,
  },
];

/**
 * Menú principal: un botón ☰ que abre un panel lateral con todas las secciones.
 * `onSeccion` permite que Inicio cambie de pestaña sin recargar la página.
 */
type PropsMenu = {
  actual?: SeccionMenu;
  onSeccion?: (seccion: SeccionMenu) => boolean | void;
  /** "boton" (celular): ☰ que abre un panel. "lateral" (compu): la barra fija de la izquierda. Pantalla elige. */
  variante?: "boton" | "lateral";
};

const PIE = "La IA propone, tus reglas deciden y vos confirmás.";

export function MenuPrincipal({
  actual,
  onSeccion,
  variante = "boton",
}: PropsMenu) {
  if (variante === "lateral") {
    return (
      <div className="flex h-full flex-col py-5">
        <Link href="/" aria-label="Ver presentación de AgenticAIX4Belo" className="self-start px-7 pb-4 text-2xl font-extrabold tracking-tight text-violeta">
          belo
        </Link>
        <ListaSecciones actual={actual} onSeccion={onSeccion} />
        <p className="px-7 text-xs text-slate-400">{PIE}</p>
      </div>
    );
  }
  return <MenuBoton actual={actual} onSeccion={onSeccion} />;
}

function MenuBoton({ actual, onSeccion }: PropsMenu) {
  const [abierto, setAbierto] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    panel.current?.querySelector<HTMLElement>("nav a")?.focus();
    const cerrarConEscape = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setAbierto(false);
    };
    document.addEventListener("keydown", cerrarConEscape);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", cerrarConEscape);
      document.body.style.overflow = "";
      boton.current?.focus();
    };
  }, [abierto]);

  return (
    <>
      <button
        ref={boton}
        type="button"
        aria-label="Abrir menú"
        aria-expanded={abierto}
        aria-controls="menu-principal"
        onClick={() => setAbierto(true)}
        className="-ml-2 grid h-11 w-11 place-items-center rounded-full text-slate-900 lg:hidden active:bg-slate-100 [@media(hover:hover)]:hover:bg-slate-100"
      >
        <Menu className="h-6 w-6" aria-hidden="true" />
      </button>

      {abierto &&
        createPortal(
          <div className="fixed inset-0 z-50 lg:hidden" role="presentation">
            <button
              type="button"
              aria-label="Cerrar menú"
              tabIndex={-1}
              onClick={() => setAbierto(false)}
              className="absolute inset-0 bg-slate-900/40"
            />
            <div
              id="menu-principal"
              ref={panel}
              role="dialog"
              aria-modal="true"
              aria-label="Menú"
              className="absolute inset-y-0 left-0 flex w-[min(20rem,85vw)] flex-col bg-white pb-[max(1rem,env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)] shadow-xl"
            >
              <div className="flex min-h-14 items-center justify-between px-4">
                <Link href="/" aria-label="Ver presentación de AgenticAIX4Belo" onClick={() => setAbierto(false)} className="inline-flex min-h-11 items-center text-xl font-extrabold tracking-tight text-violeta">
                  belo
                </Link>
                <button
                  type="button"
                  aria-label="Cerrar menú"
                  onClick={() => setAbierto(false)}
                  className="-mr-2 grid h-11 w-11 place-items-center rounded-full text-slate-500 active:bg-slate-100 [@media(hover:hover)]:hover:bg-slate-100"
                >
                  <X className="h-6 w-6" aria-hidden="true" />
                </button>
              </div>
              <ListaSecciones
                actual={actual}
                onSeccion={onSeccion}
                alElegir={() => setAbierto(false)}
              />
              <p className="px-6 text-xs text-slate-400">{PIE}</p>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

function ListaSecciones({
  actual,
  onSeccion,
  alElegir,
}: PropsMenu & { alElegir?: () => void }) {
  return (
    <nav aria-label="Secciones" className="flex-1 overflow-y-auto px-3 py-2">
      <ul className="space-y-1">
        {SECCIONES.map(({ id, texto, bajada, href, icono: Icono }) => {
          const activa = id === actual;
          return (
            <li key={id}>
              <Link
                href={href}
                aria-current={activa ? "page" : undefined}
                onClick={(evento) => {
                  if (onSeccion?.(id) === true) evento.preventDefault();
                  alElegir?.();
                }}
                className={`flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2 ${
                  activa
                    ? "bg-violeta-50"
                    : "active:bg-slate-100 [@media(hover:hover)]:hover:bg-slate-50"
                }`}
              >
                <span
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${
                    activa
                      ? "bg-violeta text-white"
                      : "bg-violeta-50 text-violeta"
                  }`}
                >
                  <Icono className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span
                    className={`block text-[15px] font-semibold ${activa ? "text-violeta" : "text-slate-900"}`}
                  >
                    {texto}
                  </span>
                  <span className="block text-[13px] text-slate-500">
                    {bajada}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
