import { ArrowDownLeft, ChevronDown, CircleHelp, Hand, Repeat2, ShieldCheck, Wallet } from "lucide-react";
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
import { PrepararPropuesta } from "./PrepararPropuesta";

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
  bloquear: { icono: Hand, fondo: "bg-rose-50", texto: "text-rose-600", chip: "bg-rose-50 text-rose-700", etiqueta: "No pago" },
  preguntar: { icono: CircleHelp, fondo: "bg-amber-50", texto: "text-amber-700", chip: "bg-amber-50 text-amber-800", etiqueta: "Te pregunto" },
} as const;

type Cuidado = { id: string; decision: keyof typeof TONO; titulo: string; porque: string; monto: string };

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
    const destino = movimiento.destino.length > 28 ? movimiento.destino.slice(0, 27) + "…" : movimiento.destino;
    const titulo =
      decision.decision === "bloquear"
        ? `No le pago a ${destino}`
        : alerta.tipo === "duplicado"
          ? `Cobro repetido de ${destino}`
          : `Primer cobro de ${destino}`;
    const porque = decision.explicacion.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? decision.explicacion;
    return [{ id: alerta.movimientoId + alerta.tipo, decision: decision.decision, titulo, porque, monto: importe(movimiento.monto, movimiento.moneda) }];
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
  const frenados = cuidados.filter((c) => c.decision === "bloquear").length;
  const preguntas = cuidados.length - frenados;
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

      {!datos.problemaHistorial && <section aria-label="Suscripciones" className={tarjeta}>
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

      {cuidados.length > 0 && (
        <section aria-labelledby="cuidados-titulo" className={tarjeta + " !p-0"}>
          <header className="flex items-center gap-3 px-4 pt-4">
            <span className={circulo + " bg-[#F4EEFF] text-[#5300DA]"}>
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 id="cuidados-titulo" className="text-[15px] font-semibold">Lo que cuido con tus reglas</h2>
              <p className="text-[13px] text-slate-600">
                {[
                  frenados > 0 && `${frenados} ${frenados === 1 ? "cobro que no pago" : "cobros que no pago"}`,
                  preguntas > 0 && `${preguntas} ${preguntas === 1 ? "para que revises" : "para que revises"}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          </header>
          <ul className="mt-3 divide-y divide-slate-100">
            {cuidados.map((c) => {
              const tono = TONO[c.decision];
              const Icono = tono.icono;
              return (
                <li key={c.id} className="flex gap-3 px-4 py-3.5">
                  <span className={"mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full " + tono.fondo}>
                    <Icono className={"h-4 w-4 " + tono.texto} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-semibold text-slate-900">{c.titulo}</p>
                      <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">{c.monto}</span>
                    </div>
                    <p className="mt-0.5 text-[13px] leading-5 text-slate-600">{c.porque}</p>
                    <span className={"mt-1.5 inline-block rounded-full px-2 py-0.5 text-xs font-semibold " + tono.chip}>
                      {tono.etiqueta}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {ingreso && reparto && (
        <section id="detalle-ingreso" aria-labelledby="ingreso-titulo" className={tarjeta + " scroll-mt-3 !p-5"}>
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
                Te propongo pasarlos a <strong className="font-semibold text-slate-900">USDC</strong>
                {reparto.tasa && <> (referencia {formatoNumero.format(reparto.tasa.tasaAnualReferencia)}% al año, variable y con riesgo {reparto.tasa.riesgo})</>}
                . Vos lo aprobás antes de mover nada.
              </p>
              <PrepararPropuesta movimientoId={ingreso.id} onPropuestaPreparada={onPropuestaPreparada} destacado />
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
