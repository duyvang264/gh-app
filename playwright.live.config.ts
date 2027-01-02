import { defineConfig } from "@playwright/test";
import { createHash, X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const dir = resolve(
  process.env.GH_KEYCLOAK_TEST_DIR ?? "../gh-fhir-core/target/kcdev",
);
const cert = new X509Certificate(readFileSync(resolve(dir, "tls.crt")));
const pin = createHash("sha256")
  .update(cert.publicKey.export({ format: "der", type: "spki" }))
  .digest("base64");

export default defineConfig({
  testDir: "./e2e-live",
  timeout: 65000,
  workers: 1,
  preserveOutput: "never",
  expect: { timeout: 8000 },
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:5173",
    actionTimeout: 9000,
    serviceWorkers: "block",
    browserName: "chromium",
    launchOptions: { args: ["--ignore-certificate-errors-spki-list=" + pin] },
    trace: "off",
    video: "off",
    screenshot: "off",
    locale: "vi-VN",
    timezoneId: "Asia/Ho_Chi_Minh",
  },
});
