import { readFileSync } from "node:fs";
import { Agent } from "node:https";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { defineConfig } from "vitest/config";
function liveProxy() {
  const dir = resolve(
    process.env.GH_KEYCLOAK_TEST_DIR ?? "../gh-fhir-core/target/kcdev",
  );
  const proxy = {
    target: "https://127.0.0.1:8444",
    agent: new Agent({ ca: readFileSync(resolve(dir, "tls.crt")) }),
    secure: true,
    changeOrigin: true,
  };
  return { "/api/v1": proxy, "/fhir": proxy };
}
export default defineConfig(({ command, mode }) => ({
  server:
    command === "serve" && mode === "live"
      ? {
          host: "127.0.0.1",
          port: 5173,
          strictPort: true,
          proxy: liveProxy(),
        }
      : undefined,
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  plugins: [react(), tailwind()],
  test: { environment: "jsdom", include: ["src/**/*.{test,spec}.{ts,tsx}"] },
}));
