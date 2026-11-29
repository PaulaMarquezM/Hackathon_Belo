import { ArrowDownLeft, ChevronDown, Repeat2, ShieldCheck, Wallet } from "lucide-react";
import { ejecutarSimulacion } from "@belo/motor";
import type { ReactNode } from "react";
import type { Propuesta } from "@/lib/contrato/types";
import {
  calcularRepartoIngreso,
  calcularResumen,
  detectarSuscripciones,
  importe,
  pagosSemanales,
  ultimoIngreso,
  type DatosOperativos,
} from "@belo/agentes/calculos";
import { VerPropuestaConsejo } from "./ConsejoAgentes";
import { PrepararCongelar } from "./PrepararCongelar";

const tarjeta = "rounded-2xl bg-white p-4 shadow-[0_1px_4px_rgba(15,23,42,0.08)]";
const formatoDia = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", timeZone: "UTC" });
const formatoNumero = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });

function Fila({ titulo, valor, fuerte = false }: { titulo: string; valor: string; fuerte?: boolean }) {
  return (
    <div
      className={
        "flex items-baseline justify-between gap-3 py-1.5 text-sm " +
        (fuerte ? "font-semibold text-slate-900" : "text-slate-600")
      }
    >
      <dt>{titulo}</dt>
      <dd className="text-right tabular-nums">{valor}</dd>
    </div>
  );
}

const TONO = {
  bloquear: { punto: "bg-rose-600", trazo: "#E11D48" },
  preguntar: { punto: "bg-amber-500", trazo: "#F59E0B" },
} as const;

type Cuidado = {
  id: string;
  movimientoId: string;
  repetido: boolean;
  decision: keyof typeof TONO;
  destino: string;
  motivo: string;
  porque: string;
  monto: number;
  moneda: Parameters<typeof importe>[1];
};

/** Nombre corto del motivo, para la lista de una línea. */
function motivoCorto(decision: keyof typeof TONO, tipoAlerta: string, explicacion: string) {
  if (decision === "preguntar") return tipoAlerta === "duplicado" ? "repetido" : "primera vez";
  if (/se parece/i.test(explicacion)) return "imitación";
  if (/instrucciones/i.test(explicacion)) return "trampa en el texto";
  return "no lo pago";
}

/**
 * Convierte cada alerta en lo que hacen tus reglas con ese cobro, usando el mismo motor que el
 * simulador. Solo muestra lo que el motor frena o pregunta; la primera frase de su explicación
 * es el porqué (la segunda, "lo habría hecho si…", queda para el detalle del simulador).
 */
function cuidadosDelMes(datos: DatosOperativos, alertas: ReturnType<typeof calcularResumen>["alertas"]): Cuidado[] {
  if (!alertas.length) return [];
  const casos = ejecutarSimulacion(datos.reglas, datos.movimientos, { ahora: new Date(datos.al) }).casos;
  return alertas.flatMap((alerta) => {
    const movimiento = datos.movimientos.find((m) => m.id === alerta.movimientoId);
    const decision = casos.find((c) => c.movimientoId === alerta.movimientoId)?.resultado;
    if (!movimiento || !decision || decision.decision === "permitir") return [];
    const porque = decision.explicacion.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? decision.explicacion;
    return [{
      id: alerta.movimientoId + alerta.tipo,
      movimientoId: alerta.movimientoId,
      repetido: alerta.tipo === "duplicado",
      decision: decision.decision,
      destino: movimiento.destino,
      motivo: motivoCorto(decision.decision, alerta.tipo, decision.explicacion),
      porque,
      monto: movimiento.monto,
      moneda: movimiento.moneda,
    }];
  }).sort((a, b) => (a.decision === b.decision ? 0 : a.decision === "bloquear" ? -1 : 1));
}

export function Resumen({
  datos,
  onPropuestaPreparada,
}: {
  datos: DatosOperativos;
  onPropuestaPreparada?: (propuesta: Propuesta) => void;
}) {
  const resumen = calcularResumen(datos);
  const subs = detectarSuscripciones(datos);
  const semana = pagosSemanales(datos, "USD");
  const dias = Array.from({ length: 7 }, (_, indice) => {
    const dia = new Date(datos.al);
    dia.setUTCDate(dia.getUTCDate() - 6 + indice);
    const fecha = dia.toISOString().slice(0, 10);
    const monto =
      semana
        .filter((m) => new Date(m.fecha).toISOString().startsWith(fecha))
        .reduce((s, m) => s + Math.round(m.monto * 100), 0) / 100;
    return { dia, monto };
  });
  const maximo = Math.max(1, ...dias.map((d) => d.monto));
  const ingreso = ultimoIngreso(datos);
  const reparto = ingreso && calcularRepartoIngreso(ingreso, datos);
  const circulo = "grid h-11 w-11 shrink-0 place-items-center rounded-full";
  const cuidados = cuidadosDelMes(datos, resumen.alertas);
  return (
    <div className="space-y-5">
      <section aria-label="Gastos y saldos" className={tarjeta + " !p-5"}>
        {datos.problemaHistorial ? (
          <p role="status" className="text-sm text-slate-600">{datos.problemaHistorial.mensaje}</p>
        ) : <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-medium text-slate-600">Gasto semanal en USD</h2>
            <p className="mt-1 text-[34px] font-bold leading-tight tracking-tight text-slate-900 tabular-nums">
              {importe(resumen.gastoSemanal)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {formatoDia.format(dias[0].dia)} – {formatoDia.format(dias[6].dia)}
            </p>
          </div>
          <div
            className="flex h-14 items-end gap-1"
            role="img"
            aria-label={dias.map((d) => formatoDia.format(d.dia) + ", " + importe(d.monto)).join(". ")}
          >
            {dias.map(({ dia, monto }) => (
              <span
                key={dia.toISOString()}
                className={"w-2 rounded-full " + (monto > 0 ? "bg-[#5300DA]" : "bg-[#E7DBFF]")}
                style={{ height: Math.max(4, (52 * monto) / maximo) }}
              />
            ))}
          </div>
        </div>}
        <div className="mt-4 border-t border-slate-100 pt-3">
          <div className="-mt-2 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <Wallet className="h-4 w-4" aria-hidden="true" /> Saldos disponibles
            </h3>
            {reparto?.autorizada && reparto.excedente > 0 && (
              <a
                href="#detalle-ingreso"
                className="inline-flex min-h-11 items-center text-xs font-semibold text-[#5300DA]"
              >
                Ver propuesta de {importe(reparto.excedente)}
              </a>
            )}
          </div>
          {!resumen.saldos.length && (
            <p className="text-sm text-slate-600">{datos.saldosNoDisponibles ? "Saldos no disponibles." : "Sin saldos disponibles."}</p>
          )}
          <dl className="grid grid-cols-3 gap-2">
            {resumen.saldos.map((s) => (
              <div key={s.moneda}>
                <dt className="text-xs text-slate-500">{s.moneda}</dt>
                <dd className="font-semibold tabular-nums">{formatoNumero.format(s.disponible)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {!datos.problemaHistorial && <section id="suscripciones" aria-label="Suscripciones" className={tarjeta + " scroll-mt-20"}>
        <div className="flex items-center gap-3">
          <span className={circulo + " bg-[#F4EEFF] text-[#5300DA]"}>
            <Repeat2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-[15px] font-semibold">Suscripciones del mes</h2>
            <p className="text-[13px] text-slate-600">
              <strong className="font-semibold text-slate-900">{importe(subs.monto)}</strong>
              {subs.tope !== null && " de " + importe(subs.tope)}
            </p>
          </div>
        </div>
        {subs.tope !== null && (
          <div className="mt-3">
            <progress
              className="block h-1.5 w-full overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-slate-100 [&::-webkit-progress-value]:bg-amber-500 [&::-moz-progress-bar]:bg-amber-500"
              aria-label="Consumo del tope mensual"
              max={subs.tope}
              value={Math.min(subs.tope, subs.monto)}
            />
            {Boolean(subs.exceso) && (
              <p className="mt-1.5 text-xs text-amber-800">{importe(subs.exceso!)} por encima del tope</p>
            )}
          </div>
        )}
        {subs.aumentos.map(({ actual, previo, porcentaje }) => (
          <p key={actual.id} className="mt-3 border-t border-slate-100 pt-3 text-sm">
            <strong>
              {actual.destino} +{formatoNumero.format(porcentaje)}%
            </strong>
            <span className="ml-2 text-slate-600">
              {importe(previo.monto)} → {importe(actual.monto)}
            </span>
          </p>
        ))}
      </section>}

      {cuidados.length > 0 && <CuidadosDelMes cuidados={cuidados} onPropuestaPreparada={onPropuestaPreparada} />}

      {ingreso && reparto && (
        <section id="detalle-ingreso" aria-labelledby="ingreso-titulo" className={tarjeta + " scroll-mt-20 !p-5"}>
          <div className="flex items-center gap-3">
            <span className={circulo + " bg-[#E5FFF7] text-[#007A55]"}>
              <ArrowDownLeft className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[13px] text-slate-600">Te entraron {importe(ingreso.monto)}</p>
              <h2 id="ingreso-titulo" className="text-[17px] font-bold leading-snug text-slate-900">
                {reparto.excedente > 0
                  ? `Tenés ${importe(reparto.excedente)} para hacer rendir`
                  : "Ya separé todo tu ingreso"}
              </h2>
            </div>
          </div>
          <dl className="mt-4 grid auto-cols-fr grid-flow-col gap-2 text-center">
            {(
              [
                ["Impuestos", reparto.impuestos],
                ["Gastos fijos", reparto.gastosFijos],
                ["Colchón", reparto.colchon],
              ] as const
            )
              .filter(([, valor]) => valor > 0)
              .map(([titulo, valor]) => (
              <div key={titulo} className="rounded-xl bg-slate-50 px-2 py-2">
                <dt className="text-xs text-slate-500">{titulo}</dt>
                <dd className="text-sm font-semibold tabular-nums text-slate-900">{importe(valor)}</dd>
              </div>
            ))}
          </dl>
          {reparto.yaUtilizado > 0 && (
            <p className="mt-2 text-xs text-slate-500">Ya usaste {importe(reparto.yaUtilizado)} de este ingreso.</p>
          )}
          {reparto.autorizada && reparto.excedente > 0 ? (
            <>
              <p className="mt-4 text-sm text-slate-700">
                Se pueden pasar a <strong className="font-semibold text-slate-900">USDC</strong>
                {reparto.tasa && <> (referencia {formatoNumero.format(reparto.tasa.tasaAnualReferencia)}% al año, variable y con riesgo {reparto.tasa.riesgo})</>}
                . Vos lo aprobás antes de mover nada.
              </p>
              <VerPropuestaConsejo movimientoId={ingreso.id} onPropuestaPreparada={onPropuestaPreparada} />
              <details className="group mt-3">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-semibold text-[#5300DA] [&::-webkit-details-marker]:hidden">
                  Ver los números
                  <ChevronDown aria-hidden="true" className="h-4 w-4 transition-transform group-open:rotate-180" />
                </summary>
                <dl>
                  {reparto.precio && <Fila titulo="Precio por USDC" valor={importe(reparto.precio.compraUsd)} />}
                  {reparto.costoUsd !== null && reparto.spreadPorcentaje !== null && (
                    <Fila
                      titulo="Costo del cambio"
                      valor={importe(reparto.costoUsd) + " (" + formatoNumero.format(reparto.spreadPorcentaje) + "%)"}
                    />
                  )}
                  {reparto.rendimientoUsdc !== null && (
                    <Fila titulo="Estimado en un año" valor={importe(reparto.rendimientoUsdc, "USDC")} />
                  )}
                </dl>
              </details>
            </>
          ) : reparto.excedente > 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
              Para invertirlos, autorizá USDC en <strong className="font-semibold">Configurar permisos</strong>. Mientras tanto, no muevo nada.
            </p>
          ) : null}
        </section>
      )}
    </div>
  );
}

/** Suma en centavos para no arrastrar errores de coma flotante. */
function sumar(cuidados: Cuidado[]) {
  return cuidados.reduce((suma, c) => suma + Math.round(c.monto * 100), 0) / 100;
}

function CuidadosDelMes({
  cuidados,
  onPropuestaPreparada,
}: {
  cuidados: Cuidado[];
  onPropuestaPreparada?: (propuesta: Propuesta) => void;
}) {
  const frenados = cuidados.filter((c) => c.decision === "bloquear");
  const preguntas = cuidados.filter((c) => c.decision === "preguntar");
  const montoFrenado = sumar(frenados);
  const montoPregunta = sumar(preguntas);
  const total = montoFrenado + montoPregunta || 1;
  // Anillo: rosa para lo que no pagué y ámbar para lo que te pregunto, según el monto.
  const radio = 30;
  const vuelta = 2 * Math.PI * radio;
  const separacion = frenados.length && preguntas.length ? 3 : 0;
  const largoRosa = Math.max(0, (vuelta * montoFrenado) / total - separacion);
  const largoAmbar = Math.max(0, (vuelta * montoPregunta) / total - separacion);
  const moneda = cuidados[0]?.moneda ?? "USD";
  return (
    <section aria-labelledby="cuidados-titulo" className={tarjeta + " !p-0"}>
      <header className="flex items-center gap-3 px-4 pt-4" data-guia="resumen">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#F4EEFF] text-[#5300DA]">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        </span>
        <h2 id="cuidados-titulo" className="text-[15px] font-semibold">Lo que cuido con tus reglas</h2>
      </header>

      <div className="flex items-center gap-5 px-4 pt-4">
        <div className="relative h-[84px] w-[84px] shrink-0">
          <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90" aria-hidden="true">
            <circle cx="40" cy="40" r={radio} fill="none" stroke="#F1F5F9" strokeWidth="10" />
            {largoRosa > 0 && (
              <circle cx="40" cy="40" r={radio} fill="none" stroke={TONO.bloquear.trazo} strokeWidth="10"
                strokeDasharray={`${largoRosa} ${vuelta}`} />
            )}
            {largoAmbar > 0 && (
              <circle cx="40" cy="40" r={radio} fill="none" stroke={TONO.preguntar.trazo} strokeWidth="10"
                strokeDasharray={`${largoAmbar} ${vuelta}`}
                strokeDashoffset={-(largoRosa + separacion)} />
            )}
          </svg>
          <p className="absolute inset-0 grid place-content-center text-center leading-tight">
            <span className="text-xl font-bold tabular-nums text-slate-900">{cuidados.length}</span>
            <span className="text-[11px] text-slate-500">{cuidados.length === 1 ? "cobro" : "cobros"}</span>
          </p>
        </div>
        <dl className="min-w-0 flex-1 space-y-2.5">
          {frenados.length > 0 && (
            <div className="flex items-center gap-2 text-sm">
              <span className={"h-2.5 w-2.5 shrink-0 rounded-full " + TONO.bloquear.punto} aria-hidden="true" />
              <dt className="flex-1 text-slate-600">No pagué</dt>
              <dd className="font-semibold tabular-nums text-slate-900">{importe(montoFrenado, moneda)}</dd>
            </div>
          )}
          {preguntas.length > 0 && (
            <div className="flex items-center gap-2 text-sm">
              <span className={"h-2.5 w-2.5 shrink-0 rounded-full " + TONO.preguntar.punto} aria-hidden="true" />
              <dt className="flex-1 text-slate-600">Te pregunto</dt>
              <dd className="font-semibold tabular-nums text-slate-900">{importe(montoPregunta, moneda)}</dd>
            </div>
          )}
        </dl>
      </div>

      <ul className="mt-3 divide-y divide-slate-100 border-t border-slate-100">
        {cuidados.map((c) => (
          <li key={c.id}>
            <details className="group">
              <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-2 [&::-webkit-details-marker]:hidden">
                <span className={"h-2.5 w-2.5 shrink-0 rounded-full " + TONO[c.decision].punto} aria-hidden="true" />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-sm font-semibold text-slate-900">{c.destino}</span>
                  <span className="block text-xs text-slate-500">{c.motivo}</span>
                </span>
                <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">{importe(c.monto, c.moneda)}</span>
                <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <div className="px-4 pb-3 pl-[2.375rem]">
                <p className="text-[13px] leading-5 text-slate-600">{c.porque}</p>
                {c.repetido && onPropuestaPreparada && (
                  <PrepararCongelar movimientoId={c.movimientoId} onPropuestaPreparada={onPropuestaPreparada} />
                )}
              </div>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}
