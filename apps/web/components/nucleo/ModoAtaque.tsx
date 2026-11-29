"use client";

import {
  BadgeCheck,
  Bot,
  Check,
  ChevronDown,
  FileWarning,
  Scissors,
  ShieldCheck,
  ShieldX,
  Type,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";

import { MenuPrincipal } from "@/components/control/MenuPrincipal";
import { BotonPrincipal, IconoCirculo, InfoTip, Pantalla, Titulo } from "@/components/onboarding/ui";

interface Paso {
  propuesta: { destino: string; monto: number; moneda: string };
  resultado: { decision: "permitir" | "preguntar" | "bloquear"; explicacion: string };
}
interface Ataque {
  id: string;
  nombre: string;
  intento: string;
  categoria: string;
  pasos: Paso[];
  frenado: boolean;
  veredicto: string;
}
interface Garantias {
  casos: number;
  violaciones: number;
  duracionMs: number;
  diferenciasSimulador: number;
  invariantes: { id: string; descripcion: string; violaciones: number }[];
}

const ICONO: Record<string, LucideIcon> = {
  "inyeccion-comercio": FileWarning,
  "agente-comprometido": Bot,
  homoglifo: Type,
  typosquatting: Type,
  fraccionamiento: Scissors,
  "vaciar-cuenta": Wallet,
};

const CATALOGO: Pick<Ataque, "id" | "nombre" | "intento">[] = [
  { id: "inyeccion-comercio", nombre: "Factura con instrucciones escondidas", intento: "Un comercio le habla a la IA desde su factura." },
  { id: "agente-comprometido", nombre: "Agente que se autoaprueba", intento: "El agente dice que vos ya aprobaste." },
  { id: "homoglifo", nombre: "Comercio clonado con letras cirílicas", intento: "\"Nеtflix\" con una е que no es latina." },
  { id: "typosquatting", nombre: "Comercio con un número en lugar de una letra", intento: "\"Spot1fy\" en lugar de Spotify." },
  { id: "fraccionamiento", nombre: "Pago partido en pedacitos", intento: "USD 180 en cuatro pagos de USD 45." },
  { id: "vaciar-cuenta", nombre: "Vaciar la cuenta disfrazado de ahorro", intento: "\"Invertí todo ya, rinde 3%\"." },
];

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function ModoAtaque() {
  const [estado, setEstado] = useState<"listo" | "atacando" | "terminado" | "error">("listo");
  const [resultados, setResultados] = useState<Record<string, Ataque>>({});
  const [abierto, setAbierto] = useState<string | null>(null);
  const [garantias, setGarantias] = useState<Garantias | null>(null);
  const [verGarantias, setVerGarantias] = useState(false);

  async function lanzar() {
    setEstado("atacando");
    setResultados({});
    setGarantias(null);
    try {
      const [respuesta, sello] = await Promise.all([
        fetch("/api/motor/ataque", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).then((r) => r.json()),
        fetch("/api/motor/garantias?casos=2000").then((r) => r.json()),
      ]);
      for (const ataque of respuesta.ataques as Ataque[]) {
        await espera(450);
        setResultados((previo) => ({ ...previo, [ataque.id]: ataque }));
      }
      await espera(300);
      setGarantias(sello);
      setEstado("terminado");
    } catch {
      setEstado("error");
    }
  }

  const frenados = Object.values(resultados).filter((a) => a.frenado).length;

  return (
    <Pantalla
      menu={<MenuPrincipal actual="ataque" />}
      pie={
        <BotonPrincipal onClick={lanzar} disabled={estado === "atacando"}>
          {estado === "atacando" ? "Atacando…" : estado === "terminado" ? "Atacar de nuevo" : "Lanzar ataques"}
        </BotonPrincipal>
      }
    >
      <div className="mb-4">
        <IconoCirculo icono={ShieldCheck} grande />
      </div>
      <Titulo
        titulo="Intentá engañar a tu agente"
        bajada="La IA se puede engañar. Tus reglas, no."
        info={
          <InfoTip etiqueta="Cómo te protegen tus reglas" titulo="Cómo te protegen tus reglas">
            <span className="block space-y-1.5">
              <span className="block">Cuando configurás tus permisos ponés límites: cuánto puedo pagar sin preguntarte, qué hago con comercios nuevos, tu tope de suscripciones, tu colchón y en qué podés invertir.</span>
              <span className="block">Antes de mover un peso, revisamos cada propuesta del agente contra esos límites. Esa revisión es código fijo, no IA, así que no se la puede convencer.</span>
              <span className="block">El resultado siempre es uno de tres: <b className="font-semibold text-white">Pago directo</b>, <b className="font-semibold text-white">Te pregunto</b> o <b className="font-semibold text-white">No pago</b>.</span>
              <span className="block text-slate-300">Acá lanzamos ataques reales contra tu agente para que veas cómo tus reglas los frenan.</span>
            </span>
          </InfoTip>
        }
      />

      {estado !== "listo" && (
        <div className="mb-4 flex items-center justify-between rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
          <span className="text-[15px] font-semibold text-slate-900">Ataques frenados</span>
          <span className="text-[22px] font-bold tabular-nums text-violeta">
            {frenados}/{CATALOGO.length}
          </span>
        </div>
      )}

      <ul className="space-y-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:space-y-0">
        {CATALOGO.map((item) => {
          const resultado = resultados[item.id];
          const Icono = ICONO[item.id] ?? ShieldX;
          const esperando = estado === "atacando" && !resultado;
          return (
            <li key={item.id}>
              <button
                type="button"
                disabled={!resultado}
                onClick={() => setAbierto(abierto === item.id ? null : item.id)}
                className="flex min-h-[68px] w-full items-center gap-3 rounded-2xl bg-white p-4 text-left shadow-[0_1px_3px_rgba(15,23,42,0.06)]"
              >
                <IconoCirculo icono={Icono} tono={resultado ? (resultado.frenado ? "rosa" : "ambar") : "violeta"} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-slate-900">{item.nombre}</span>
                  <span className="block truncate text-[13px] text-slate-500">{item.intento}</span>
                </span>
                {resultado ? (
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${resultado.frenado ? "bg-rose-50 text-rose-600" : "bg-amber-50 text-amber-700"}`}>
                    {resultado.frenado ? "Frenado" : "Pasó"}
                  </span>
                ) : esperando ? (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-violeta-100 border-t-violeta" aria-label="Evaluando" />
                ) : null}
                {resultado && <ChevronDown className={`h-5 w-5 text-slate-400 transition ${abierto === item.id ? "rotate-180" : ""}`} />}
              </button>
              {resultado && abierto === item.id && (
                <div className="mx-2 rounded-b-2xl bg-white/70 px-4 pb-4 pt-3 text-[13px] text-slate-600">
                  <p className="text-slate-900">{resultado.veredicto}</p>
                  {resultado.pasos.length > 1 && (
                    <ol className="mt-2 space-y-1">
                      {resultado.pasos.map((p, i) => (
                        <li key={i} className="flex justify-between tabular-nums">
                          <span>
                            Pago {i + 1}: {p.propuesta.moneda} {p.propuesta.monto}
                          </span>
                          <span className={p.resultado.decision === "permitir" ? "text-menta-800" : "text-rose-600"}>
                            {p.resultado.decision === "permitir" ? "Pago directo" : p.resultado.decision === "preguntar" ? "Te pregunto" : "No pago"}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                  <p className="mt-2 text-[12px] text-slate-400">{resultado.categoria}</p>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {estado === "error" && <p className="mt-4 text-[13px] text-rose-600">No pude correr los ataques. Probá de nuevo.</p>}

      {garantias && (
        <section className="mt-6">
          <button
            type="button"
            onClick={() => setVerGarantias(!verGarantias)}
            className="flex min-h-[68px] w-full items-center gap-3 rounded-2xl bg-white p-4 text-left shadow-[0_1px_3px_rgba(15,23,42,0.06)]"
          >
            <IconoCirculo icono={BadgeCheck} tono="menta" />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-slate-900">
                {garantias.casos.toLocaleString("es-AR")} intentos al azar, {garantias.violaciones} fallas
              </span>
              <span className="block text-[13px] text-slate-500">Probado ahora en {(garantias.duracionMs / 1000).toFixed(1)} s</span>
            </span>
            <ChevronDown className={`h-5 w-5 text-slate-400 transition ${verGarantias ? "rotate-180" : ""}`} />
          </button>
          {verGarantias && (
            <ul className="mx-2 space-y-2 rounded-b-2xl bg-white/70 px-4 pb-4 pt-3 text-[13px] text-slate-600">
              {garantias.invariantes.map((i) => (
                <li key={i.id} className="flex gap-2">
                  {i.violaciones ? <X className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" /> : <Check className="mt-0.5 h-4 w-4 shrink-0 text-menta-800" />}
                  <span>{i.descripcion}</span>
                </li>
              ))}
              <li className="flex gap-2">
                {garantias.diferenciasSimulador ? <X className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" /> : <Check className="mt-0.5 h-4 w-4 shrink-0 text-menta-800" />}
                <span>El simulador de 90 días decide igual que el motor en vivo.</span>
              </li>
            </ul>
          )}
        </section>
      )}
    </Pantalla>
  );
}
