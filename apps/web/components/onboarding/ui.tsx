"use client";

import {
  ArrowUpRight,
  ChevronLeft,
  Coins,
  PiggyBank,
  Repeat,
  Store,
  TrendingUp,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { cloneElement, isValidElement, useEffect } from "react";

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
  pieSoloCelular,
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
  /** El pie se oculta en compu, donde la barra lateral ya lo reemplaza (por ejemplo, las pestañas de Inicio). */
  pieSoloCelular?: boolean;
}) {
  const lateral = isValidElement(menu) ? cloneElement(menu as React.ReactElement<{ variante?: string }>, { variante: "lateral" }) : null;
  return (
    <div className={lateral ? "lg:pl-72" : undefined}>
      {lateral && (
        <aside className="fixed inset-y-0 left-0 z-20 hidden w-72 border-r border-slate-200/70 bg-white lg:block">{lateral}</aside>
      )}
      <div className={`mx-auto flex min-h-dvh w-full max-w-md flex-col bg-fondo ${lateral ? "lg:max-w-6xl" : "sm:max-w-lg"}`}>
        <header className={`sticky top-0 z-10 flex min-h-14 items-center gap-3 bg-fondo/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur ${lateral ? "lg:min-h-16 lg:px-10" : ""}`}>
          {onAtras ? (
            <button type="button" onClick={onAtras} aria-label={textoAtras ?? "Atrás"} className="-ml-2 inline-flex h-10 items-center gap-1 rounded-full px-2 text-slate-900 hover:bg-slate-100">
              <ChevronLeft className="h-6 w-6" />
              {textoAtras && <span className="text-sm font-semibold text-violeta">{textoAtras}</span>}
            </button>
          ) : (
            <>
              {menu}
              <span className={`text-xl font-extrabold tracking-tight text-violeta ${lateral ? "lg:hidden" : ""}`}>belo</span>
            </>
          )}
          {pasos && (
            <div className="flex flex-1 gap-1" aria-label={`Paso ${pasos.actual} de ${pasos.total}`}>
              {Array.from({ length: pasos.total }, (_, i) => (
                <span key={i} className={`h-1 flex-1 rounded-full transition-colors ${i < pasos.actual ? "bg-violeta" : "bg-slate-200"}`} />
              ))}
            </div>
          )}
          {derecha && <div className="ml-auto">{derecha}</div>}
        </header>
        <main className={`flex-1 px-5 pb-6 pt-2 ${lateral ? "lg:px-10 lg:pb-10" : ""}`}>{children}</main>
        {pie && (
          <footer className={`sticky bottom-0 z-10 bg-gradient-to-t from-fondo via-fondo to-fondo/0 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4 ${pieSoloCelular ? "lg:hidden" : ""}`}>
            <div className={lateral ? "lg:mx-auto lg:max-w-md" : undefined}>{pie}</div>
          </footer>
        )}
      </div>
    </div>
  );
}

export function Titulo({ titulo, bajada, extra }: { titulo: string; bajada?: string; extra?: React.ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="text-[26px] font-bold leading-tight tracking-tight text-slate-900">{titulo}</h1>
      {(bajada || extra) && (
        <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[15px] text-slate-500">
          {bajada}
          {extra}
        </p>
      )}
    </div>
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

/** Hoja que sube desde abajo, como en la app. */
export function Hoja({ abierta, onCerrar, children }: { abierta: boolean; onCerrar: () => void; children: React.ReactNode }) {
  useEffect(() => {
    if (!abierta) return;
    const alTeclear = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierta, onCerrar]);

  if (!abierta) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true">
      <button type="button" aria-label="Cerrar" onClick={onCerrar} className="absolute inset-0 bg-slate-900/40 animate-[aparecer_150ms_ease-out]" />
      <div className="relative w-full max-w-md rounded-t-[28px] bg-white px-5 pb-8 pt-3 shadow-2xl animate-[subir_200ms_ease-out]">
        <span className="mx-auto mb-4 block h-1 w-10 rounded-full bg-slate-200" />
        {children}
      </div>
    </div>
  );
}
