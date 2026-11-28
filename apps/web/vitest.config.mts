import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@belo/motor": fileURLToPath(new URL("../../packages/motor/src/index.ts", import.meta.url)),
      "@belo/belo/seed": fileURLToPath(new URL("../../packages/belo/src/mock/seed.ts", import.meta.url)),
      "@belo/belo": fileURLToPath(new URL("../../packages/belo/src/index.ts", import.meta.url)),
      "@": fileURLToPath(new URL("./", import.meta.url)),
      "server-only": fileURLToPath(new URL("./test/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // Las pruebas de UI declaran jsdom de forma explícita con
    // `@vitest-environment` para que el resto de rutas permanezca en Node.
    include: ["**/*.test.{ts,tsx}", "../../packages/*/{src,scripts,test}/**/*.test.ts"],
    exclude: ["node_modules/**", ".next/**"],
  },
});
