import type { NextConfig } from "next";

/** Los paquetes del workspace publican TypeScript y subpaths de `exports`. */
const nextConfig: NextConfig = {
  // Conservá los enlaces al panel anteriores a la presentación pública.
  async redirects() {
    return ["ver", "belo"].map((key) => ({
      source: "/",
      has: [{ type: "query" as const, key }],
      destination: "/panel",
      permanent: false,
    }));
  },
  transpilePackages: ["@belo/agentes", "@belo/belo", "@belo/motor"],
};

export default nextConfig;
