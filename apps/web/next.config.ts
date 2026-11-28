import type { NextConfig } from "next";

/** Los paquetes del workspace publican TypeScript y subpaths de `exports`. */
const nextConfig: NextConfig = {
  transpilePackages: ["@belo/agentes", "@belo/belo", "@belo/motor"],
};

export default nextConfig;
