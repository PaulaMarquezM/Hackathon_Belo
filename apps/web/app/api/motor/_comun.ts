import { apiErrorSchema } from "@/lib/contrato/schemas";

export function errorJson(error: string, status: number, code?: string) {
  return Response.json(apiErrorSchema.parse({ error, code }), { status });
}

export async function leerJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

export function detalleZod(issues: { path: (string | number)[]; message: string }[]) {
  return issues
    .slice(0, 3)
    .map((i) => `${i.path.join(".") || "body"}: ${i.message}`)
    .join("; ")
    .slice(0, 480);
}
