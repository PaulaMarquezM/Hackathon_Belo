import type { resumirUsoIA } from "@belo/agentes/ia";

const usd = (valor: number) =>
  "USD " + valor.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 8 });

export function CostoIA({ uso }: { uso: ReturnType<typeof resumirUsoIA> }) {
  return (
    <details className="rounded-2xl bg-white px-4 py-2 shadow-[0_1px_4px_rgba(15,23,42,0.08)]">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm font-semibold">
        Costo de IA{" "}
        <span className="text-xs font-medium text-slate-600">
          {uso.costoUsd === null ? "Medición incompleta" : usd(uso.costoUsd)}
        </span>
      </summary>
      <dl className="space-y-2 border-t border-slate-100 py-3 text-sm">
        <div className="flex justify-between gap-2">
          <dt>Llamadas de la sesión</dt>
          <dd>{uso.llamadas}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt>Tokens medidos · entrada / salida</dt>
          <dd>
            {uso.tokensEntrada} / {uso.tokensSalida}
          </dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt>Por usuario al mes</dt>
          <dd>{uso.mensualUsd === null ? "Sin estimación" : usd(uso.mensualUsd)}</dd>
        </div>
      </dl>
      <p className="pb-2 text-xs text-slate-600">
        {uso.llamadas === 0
          ? "Todavía no hubo llamadas al proveedor."
          : uso.sinMedicion > 0
            ? "El proveedor no informó todos los tokens."
            : uso.costoUsd === null
              ? "Hay un modelo sin tarifa registrada."
              : "Proyección para 30 llamadas al costo promedio de esta sesión."}
      </p>
    </details>
  );
}
