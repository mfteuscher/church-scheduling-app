import { createRequire } from "node:module";
// @next/env is CommonJS; require works in both tsx ESM scripts and drizzle-kit.
const { loadEnvConfig } = createRequire(`${process.cwd()}/package.json`)(
  "@next/env",
);
loadEnvConfig(process.cwd());
