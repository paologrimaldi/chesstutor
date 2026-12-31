import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg", "stockfish"],
  devIndicators: false,
};
export default config;
