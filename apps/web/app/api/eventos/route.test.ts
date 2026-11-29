import { expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { datosSeed } from "@belo/agentes/fixtures";
import { POST } from "./route";

vi.mock("@/app/(operaciones)/_lib/datos", () => ({ cargarDatosOperativos: async () => datosSeed }));

it("entrega la explicación del aumento aunque el cobro no requiera una propuesta", async () => {
  vi.stubEnv("OPENAI_API_KEY", "");
  try {
    const resp = await POST(new NextRequest("http://localhost/api/eventos", {
      method: "POST", body: JSON.stringify({ tipo: "cobro", movimientoId: "mov-demo-netflix-subida-001" }),
    }));
    expect(resp.status).toBe(200);
    expect((await resp.json()).respuesta).toContain("Netflix subió 20%");
  } finally {
    vi.unstubAllEnvs();
  }
});
