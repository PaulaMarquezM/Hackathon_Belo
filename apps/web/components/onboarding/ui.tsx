"use client";

import {
  ArrowUpRight,
  ChevronLeft,
  Coins,
  Info,
  PiggyBank,
  Repeat,
  Store,
  TrendingUp,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { cloneElement, isValidElement, useEffect, useId, useRef, useState } from "react";

import type { Regla } from "@/lib/contrato/types";

/** Piezas visuales con la estética de la app de Belo: fondo claro, tarjetas blancas, íconos en círculo violeta. */

export const ICONO_REGLA: Record<Regla["tipo"], LucideIcon> = {
  max_por_pago: ArrowUpRight,
  max_diario_destinatario: UserRound,
  destinatario_nuevo: Store,
  subida_precio: TrendingUp,
  tope_suscripciones_mes: Repeat,
  saldo_minimo: PiggyBank,
  inversion_autorizada: Coins,
};

export const ICONO_DILEMA: Record<string, LucideIcon> = {
  "dilema-pago-grande": ArrowUpRight,
  "dilema-misma-persona": UserRound,
  "dilema-comercio-nuevo": Store,
  "dilema-subida-precio": TrendingUp,
  "dilema-tope-suscripciones": Repeat,
  "dilema-colchon-inversion": PiggyBank,
};

export function Pantalla({
  children,
  pie,
  onAtras,
  textoAtras,
  pasos,
  derecha,
  menu,
  flujo = false,
}: {
  children: React.ReactNode;
  pie?: React.ReactNode;
  onAtras?: () => void;
  textoAtras?: string;
  pasos?: { actual: number; total: number };
  /** Algo chico a la derecha del encabezado, por ejemplo el estado de Belo. */
  derecha?: React.ReactNode;
  /** Botón del menú principal, a la izquierda del logo. Las pantallas de un flujo usan `onAtras`. */
  menu?: React.ReactNode;
  /** Las pantallas de configuración usan dos columnas también en tablet y acercan la acción al contenido. */
  flujo?: boolean;
}) {
  const lateral = isValidElement(menu) ? cloneElement(menu as React.ReactElement<{ variante?: string }>, { variante: "lateral" }) : null;
  const ancho = flujo ? "md:max-w-5xl lg:max-w-6xl" : lateral ? "lg:max-w-6xl" : "sm:max-w-lg";
  return (
    <div className={lateral ? "lg:pl-72" : undefined}>
      {lateral && (
        <aside className="fixed inset-y-0 left-0 z-20 hidden w-72 border-r border-slate-200/70 bg-white lg:block">{lateral}</aside>
      )}
      <div className={`mx-auto flex min-h-dvh w-full max-w-md flex-col bg-fondo ${ancho}`}>
        <header className={`sticky top-0 z-10 flex min-h-14 items-center gap-3 bg-fondo/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur ${lateral ? "lg:min-h-16 lg:px-10" : ""}`}>
          {onAtras ? (
            <button type="button" onClick={onAtras} aria-label={textoAtras ?? "Atrás"} className="-ml-2 inline-flex min-h-11 min-w-11 items-center gap-1 rounded-full px-2 text-slate-900 hover:bg-slate-100">
              <ChevronLeft className="h-6 w-6" />
              {textoAtras && <span className="hidden text-sm font-semibold text-violeta md:inline">{textoAtras}</span>}
            </button>
          ) : (
            <>
              {menu}
              <span className={`text-xl font-extrabold tracking-tight text-violeta ${lateral ? "lg:hidden" : ""}`}>belo</span>
            </>
          )}
          {pasos && (
            <div className="flex flex-1 items-center gap-3 md:ml-auto md:max-w-xs">
              <span className="hidden shrink-0 text-sm font-medium text-slate-600 md:inline">Pregunta {pasos.actual} de {pasos.total}</span>
              <div role="progressbar" aria-label="Preguntas" aria-valuenow={pasos.actual} aria-valuemin={0} aria-valuemax={pasos.total} className="flex flex-1 gap-1">
                {Array.from({ length: pasos.total }, (_, i) => (
                  <span key={i} className={`h-1 flex-1 rounded-full transition-colors ${i < pasos.actual ? "bg-violeta" : "bg-slate-200"}`} />
                ))}
              </div>
            </div>
          )}
          {derecha && <div className="ml-auto">{derecha}</div>}
        </header>
        <main className={`flex-1 px-5 pb-6 pt-2 ${flujo ? "md:flex-none md:px-8 md:pb-2 lg:px-10" : lateral ? "lg:px-10 lg:pb-10" : ""}`}>{children}</main>
        {pie && (
          <footer className={`sticky bottom-0 z-10 bg-gradient-to-t from-fondo via-fondo to-fondo/0 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4 ${flujo ? "md:bg-fondo md:bg-none md:px-8 md:py-4 lg:px-10" : ""}`}>
            <div className={flujo ? "md:ml-auto md:max-w-xs" : lateral ? "lg:mx-auto lg:max-w-md" : undefined}>{pie}</div>
          </footer>
        )}
      </div>
    </div>
  );
}

export function Titulo({ titulo, bajada, extra, info }: { titulo: string; bajada?: string; extra?: React.ReactNode; info?: React.ReactNode }) {
  return (
    <div className="relative mb-6">
      <div className="flex items-center">
        <h1 className="text-[26px] font-bold leading-tight tracking-tight text-slate-900">{titulo}</h1>
        {info}
      </div>
      {(bajada || extra) && (
        <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[15px] text-slate-500">
          {bajada}
          {extra}
        </p>
      )}
    </div>
  );
}

/**
 * Botón "i" con una explicación. Se abre al pasar el mouse, con el foco del teclado o tocándolo en el celular.
 * El globo se ubica debajo del título (el contenedor `relative` más cercano) para no salirse de la pantalla.
 */
export function InfoTip({ etiqueta, titulo, children }: { etiqueta: string; titulo: string; children: React.ReactNode }) {
  const [abierto, setAbierto] = useState(false);
  const id = useId();
  const caja = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const cerrar = (evento: PointerEvent | KeyboardEvent) => {
      if (evento instanceof KeyboardEvent ? evento.key === "Escape" : !caja.current?.contains(evento.target as Node)) setAbierto(false);
    };
    document.addEventListener("pointerdown", cerrar);
    document.addEventListener("keydown", cerrar);
    return () => {
      document.removeEventListener("pointerdown", cerrar);
      document.removeEventListener("keydown", cerrar);
    };
  }, [abierto]);

  return (
    <span
      ref={caja}
      className="shrink-0"
      // Solo el mouse abre al pasar por encima; en el celular un toque abre y otro cierra.
      onPointerEnter={(e) => e.pointerType === "mouse" && setAbierto(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setAbierto(false)}
    >
      <button
        type="button"
        aria-label={etiqueta}
        aria-expanded={abierto}
        aria-controls={id}
        onClick={(e) => setAbierto((v) => (e.nativeEvent instanceof PointerEvent && e.nativeEvent.pointerType === "mouse" ? true : !v))}
        onFocus={(e) => e.currentTarget.matches(":focus-visible") && setAbierto(true)}
        onBlur={(e) => !caja.current?.contains(e.relatedTarget as Node) && setAbierto(false)}
        className="-mr-2 ml-0.5 inline-grid h-11 w-11 shrink-0 place-items-center rounded-full align-middle text-slate-400 transition-colors hover:text-violeta focus-visible:text-violeta focus-visible:outline-2 focus-visible:outline-violeta"
      >
        <Info className="h-5 w-5" aria-hidden="true" />
      </button>
      {abierto && (
        <span
          id={id}
          role="tooltip"
          className="absolute inset-x-0 top-full z-30 mt-2 block rounded-2xl bg-slate-900 p-4 text-left text-[13px] font-normal leading-5 tracking-normal text-slate-100 shadow-xl"
        >
          <span className="mb-1.5 block text-[14px] font-semibold text-white">{titulo}</span>
          {children}
        </span>
      )}
    </span>
  );
}

export function IconoCirculo({ icono: Icono, tono = "violeta", grande = false }: { icono: LucideIcon; tono?: "violeta" | "menta" | "ambar" | "rosa"; grande?: boolean }) {
  const tonos = {
    violeta: "bg-violeta-50 text-violeta",
    menta: "bg-menta-50 text-menta-800",
    ambar: "bg-amber-50 text-amber-600",
    rosa: "bg-rose-50 text-rose-600",
  };
  return (
    <span className={`grid shrink-0 place-items-center rounded-full ${tonos[tono]} ${grande ? "h-16 w-16" : "h-11 w-11"}`}>
      <Icono className={grande ? "h-8 w-8" : "h-5 w-5"} strokeWidth={2} />
    </span>
  );
}

export function BotonPrincipal({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="h-14 w-full rounded-full bg-violeta text-base font-semibold text-white shadow-lg shadow-violeta/20 transition active:scale-[0.98] disabled:opacity-60"
    >
      {children}
    </button>
  );
}

/** Hoja inferior en celular y diálogo centrado con foco contenido en escritorio. */
export function Hoja({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: React.ReactNode }) {
  const referencia = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialogo = referencia.current;
    if (!dialogo) return;
    const disparador = document.activeElement;
    dialogo.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialogo.close();
      document.body.style.overflow = overflow;
      if (disparador instanceof HTMLElement && disparador.isConnected) {
        disparador.focus({ preventScroll: true });
      }
    };
  }, []);

  return (
    <dialog
      ref={referencia}
      aria-label={titulo}
      onCancel={(evento) => { evento.preventDefault(); onCerrar(); }}
      onClick={(evento) => { if (evento.target === evento.currentTarget) onCerrar(); }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none items-end justify-center bg-transparent p-0 open:flex backdrop:bg-slate-900/40 md:items-center md:p-6"
    >
      <div className="relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl animate-[subir_200ms_ease-out] md:rounded-[28px] md:p-7 md:animate-[aparecer_150ms_ease-out]">
        <span aria-hidden="true" className="mx-auto mb-4 block h-1 w-10 rounded-full bg-slate-200 md:hidden" />
        <button type="button" aria-label="Cerrar ajuste" onClick={onCerrar} className="absolute right-3 top-3 hidden h-11 w-11 place-items-center rounded-full text-slate-500 hover:bg-fondo md:grid">
          <X aria-hidden="true" className="h-5 w-5" />
        </button>
        {children}
      </div>
    </dialog>
  );
}
