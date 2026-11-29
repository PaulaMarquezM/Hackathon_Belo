"use client";

import { ArrowUp, ChevronRight, MessageCircle } from "lucide-react";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { chatResponseSchema, MAX_PREGUNTAS_ANTERIORES } from "@/lib/contrato/schemas";

const preguntas = [
  "¿Cuánto gasté esta semana?",
  "¿Cuánto llevo en suscripciones?",
  "¿Cuál fue mi mayor gasto?",
  "¿Cuánto recibí este mes?",
  "¿Qué comercios son nuevos?",
  "¿Dónde puedo gastar menos?",
];
type Turno = { pregunta: string; respuesta: string; fuentes: string[] };

export function Chat({
  movimientos = {},
  integrada = false,
}: {
  movimientos?: Record<string, string>;
  integrada?: boolean;
}) {
  const router = useRouter();
  const [mensaje, setMensaje] = useState("");
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [pendiente, setPendiente] = useState("");
  const [error, setError] = useState("");
  const enCurso = useRef(false);
  async function enviar(texto: string) {
    const pregunta = texto.trim();
    if (!pregunta || enCurso.current) return;
    enCurso.current = true;
    setError("");
    setPendiente(pregunta);
    setMensaje("");
    try {
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mensaje: pregunta,
          preguntasAnteriores: turnos.length
            ? turnos.slice(-MAX_PREGUNTAS_ANTERIORES).map((turno) => turno.pregunta)
            : undefined,
        }),
      });
      if (!r.ok) throw new Error();
      const respuesta = chatResponseSchema.parse(await r.json());
      setTurnos((anteriores) => [...anteriores, { pregunta, ...respuesta }]);
      // La sesión de IA se contabiliza en una cookie httpOnly. Refrescamos sólo
      // tras una respuesta exitosa para que CostoIA reciba el uso actualizado;
      // no existe un efecto que pueda volver a disparar esta solicitud.
      router.refresh();
    } catch {
      setMensaje(pregunta);
      setError("No pudimos cargar la respuesta. Podés volver a enviarla.");
    } finally {
      enCurso.current = false;
      setPendiente("");
    }
  }

  const opciones = (
    <div className="grid gap-2">
      {preguntas.map((p) => (
        <button
          key={p}
          type="button"
          disabled={Boolean(pendiente)}
          onClick={() => enviar(p)}
          className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-white px-4 py-2 text-left text-sm font-medium text-[#4300B2] shadow-sm hover:bg-[#F4EEFF] disabled:opacity-60"
        >
          {p}
          <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
      ))}
    </div>
  );

  return (
    <section aria-label="Chat sobre tus movimientos" className="space-y-4">
      {!turnos.length ? (
        opciones
      ) : (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-[#5300DA]">
            <MessageCircle className="h-4 w-4" />
            Preguntas frecuentes
          </summary>
          {opciones}
        </details>
      )}
      <div role="log" aria-label="Conversación" aria-live="polite" className="space-y-4">
        {turnos.map((turno, i) => (
          <div key={i} className="space-y-2">
            <p className="ml-8 w-fit justify-self-end rounded-2xl rounded-br-sm bg-[#F4EEFF] px-4 py-3 text-sm">
              {turno.pregunta}
            </p>
            <div className="mr-3 rounded-2xl rounded-bl-sm bg-white px-4 py-3 text-sm shadow-sm">
              <p>{turno.respuesta}</p>
              {turno.fuentes.length > 0 && (
                <details className="mt-1">
                  <summary className="flex min-h-11 cursor-pointer items-center text-xs font-semibold text-[#5300DA]">
                    Ver movimientos ({turno.fuentes.length})
                  </summary>
                  <ul className="space-y-1.5 border-t border-slate-100 pt-2 text-xs text-slate-600">
                    {turno.fuentes.map((id) => (
                      <li key={id}>{movimientos[id] ?? id}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          </div>
        ))}
        {pendiente && (
          <div className="space-y-2 text-sm">
            <p className="ml-8 rounded-2xl bg-[#F4EEFF] px-4 py-3">{pendiente}</p>
            <p className="px-1 text-slate-600">Revisando tus movimientos…</p>
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-rose-700">
          {error}
        </p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void enviar(mensaje);
        }}
        className={(integrada ? "" : "sticky bottom-3 ") + "flex items-center gap-2 rounded-full bg-white p-1.5 pl-4 shadow-[0_2px_14px_rgba(15,23,42,0.12)]"}
      >
        <input
          value={mensaje}
          onChange={(e) => setMensaje(e.target.value)}
          maxLength={500}
          aria-label="Tu pregunta"
          placeholder="Escribí tu pregunta"
          disabled={Boolean(pendiente)}
          className="min-w-0 flex-1 rounded-lg bg-transparent py-2 text-base focus-visible:outline-[#5300DA]"
        />
        <button
          type="submit"
          aria-label="Enviar pregunta"
          disabled={!mensaje.trim() || Boolean(pendiente)}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#5300DA] text-white disabled:bg-[#E7DBFF] disabled:text-[#684E89]"
        >
          <ArrowUp className="h-5 w-5" aria-hidden="true" />
        </button>
      </form>
    </section>
  );
}
