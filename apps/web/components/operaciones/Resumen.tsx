import { ArrowDownLeft, ChevronDown, Repeat2, ShieldAlert, Wallet } from "lucide-react";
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

function Detalle({
  icono,
  titulo,
  bajada,
  children,
}: {
  icono: ReactNode;
  titulo: string;
  bajada: string;
  children: ReactNode;
}) {
  return (
    <details className={tarjeta + " group"}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
        {icono}
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold">{titulo}</span>
          <span className="mt-0.5 block text-[13px] text-slate-600">{bajada}</span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="mt-3 border-t border-slate-100 pt-3">{children}</div>
    </details>
  );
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

      {resumen.alertas.map((alerta) => {
        const movimiento = datos.movimientos.find((m) => m.id === alerta.movimientoId);
        return (
          <Detalle
            key={alerta.movimientoId + alerta.tipo}
            titulo={alerta.tipo === "duplicado" ? "Posible cobro duplicado" : "Comercio nuevo"}
            bajada={
              movimiento
                ? movimiento.destino + " · " + importe(movimiento.monto, movimiento.moneda)
                : "Revisá el movimiento"
            }
            icono={
              <span className={circulo + " bg-amber-50 text-amber-700"}>
                <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              </span>
            }
          >
            <p className="text-sm text-slate-700">{alerta.explicacion}</p>
          </Detalle>
        );
      })}

      {ingreso && reparto && (
        <Detalle
          titulo="Reparto de tu ingreso"
          bajada={
            importe(ingreso.monto) +
            (reparto.autorizada && reparto.excedente > 0 ? " · Ver propuesta" : " · Ver reparto")
          }
          icono={
            <span className={circulo + " bg-[#E5FFF7] text-[#007A55]"}>
              <ArrowDownLeft className="h-5 w-5" aria-hidden="true" />
            </span>
          }
        >
          <dl id="detalle-ingreso" className="scroll-mt-3">
            <Fila titulo="Impuestos" valor={importe(reparto.impuestos)} />
            <Fila titulo="Gastos fijos" valor={importe(reparto.gastosFijos)} />
            <Fila titulo="Colchón" valor={importe(reparto.colchon)} />
            {reparto.yaUtilizado > 0 && <Fila titulo="Ya utilizado" valor={importe(reparto.yaUtilizado)} />}
            <Fila titulo="Excedente" valor={importe(reparto.excedente)} fuerte />
          </dl>
          {reparto.autorizada && reparto.excedente > 0 ? (
            <div className="mt-3 rounded-xl bg-[#F4EEFF] p-3">
              <h3 className="text-sm font-semibold">Conversión autorizada a USDC</h3>
              <dl className="mt-1">
                {reparto.precio && (
                  <Fila titulo="Precio por USDC" valor={importe(reparto.precio.compraUsd)} />
                )}
                {reparto.costoUsd !== null && reparto.spreadPorcentaje !== null && (
                  <Fila
                    titulo="Costo del cambio"
                    valor={
                      importe(reparto.costoUsd) + " (" + formatoNumero.format(reparto.spreadPorcentaje) + "%)"
                    }
                  />
                )}
                {reparto.tasa && (
                  <Fila
                    titulo="Tasa anual de referencia"
                    valor={formatoNumero.format(reparto.tasa.tasaAnualReferencia) + "%"}
                  />
                )}
                {reparto.rendimientoUsdc !== null && (
                  <Fila titulo="Estimado en un año" valor={importe(reparto.rendimientoUsdc, "USDC")} />
                )}
              </dl>
              {reparto.tasa && (
                <p className="mt-2 text-xs text-slate-600">
                  El rendimiento es variable y tiene riesgo {reparto.tasa.riesgo}.
                </p>
              )}
              <PrepararPropuesta movimientoId={ingreso.id} onPropuestaPreparada={onPropuestaPreparada} />
            </div>
          ) : (
            <p className="mt-2 text-sm text-slate-600">
              No hay una conversión disponible con tus reglas actuales.
            </p>
          )}
        </Detalle>
      )}
    </div>
  );
}
