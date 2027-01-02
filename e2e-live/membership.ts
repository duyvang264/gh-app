import { execFileSync } from "node:child_process";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";

// Opt-in only. Accept the single disposable cluster made by pg17.sh --serve.
export async function withRevokedEditor(
  dir: string,
  check: () => Promise<void>,
) {
  if (!process.env.GH_FE04_PG_WORK)
    throw Error("Missing temporary test cluster");
  const work = realpathSync(process.env.GH_FE04_PG_WORK);
  if (
    dirname(work) !== realpathSync(tmpdir()) ||
    !/^gh-spike\.[a-zA-Z0-9]{8}$/.test(basename(work)) ||
    statSync(work).uid !== process.getuid?.() ||
    statSync(work).mode & 0o077
  ) {
    throw Error("Expected a private temporary pg17.sh cluster");
  }
  const data = join(work, "data");
  const [, path, , port] = readFileSync(
    join(data, "postmaster.pid"),
    "utf8",
  ).split("\n");
  if (
    realpathSync(path) !== data ||
    !/^\d{4,5}$/.test(port) ||
    readFileSync(join(data, "PG_VERSION"), "utf8").trim() !== "17"
  )
    throw Error("Invalid temporary cluster");
  const password = readFileSync(join(work, "pw"), "utf8").trim();
  if (!/^[0-9a-f]{64}$/.test(password)) throw Error("Invalid test fixture");
  function query(db: string, sql: string) {
    try {
      return execFileSync(
        "psql",
        [
          "-XAtqw",
          "-h",
          "127.0.0.1",
          "-p",
          port,
          "-U",
          "gh_spike",
          "-d",
          db,
          "-v",
          "ON_ERROR_STOP=1",
          "-c",
          sql,
        ],
        {
          encoding: "utf8",
          env: {
            PATH: process.env.PATH,
            PGPASSWORD: password,
            PGCONNECT_TIMEOUT: "3",
          },
          stdio: ["ignore", "pipe", "pipe"],
        },
      ).trim();
    } catch {
      throw Error("Disposable PostgreSQL fixture unavailable");
    }
  }
  const db = query(
    "postgres",
    "select datname from pg_database where datname ~ '^gh_spike_[a-f0-9]{24}$'",
  );
  if (
    !/^gh_spike_[a-f0-9]{24}$/.test(db) ||
    realpathSync(query(db, "show data_directory")) !== data
  )
    throw Error("Expected a single isolated test database");
  const accounts: {
    tenant: string;
    client: string;
    subject: string;
    permissions: string[];
  }[] = JSON.parse(readFileSync(join(dir, "memberships.json"), "utf8"));
  const editors = accounts.filter(
    (a) =>
      a.tenant === "ALPHA" &&
      a.client === "gh-app" &&
      a.permissions.slice().sort().join() ===
        "patient:read,patient:search,patient:update",
  );
  const subject = editors[0]?.subject;
  if (editors.length !== 1 || !/^[a-f0-9-]{36}$/.test(subject))
    throw Error("Expected one synthetic editor");
  function setActive(active: boolean) {
    const value = query(
      db,
      `update platform.tenant_membership set active=${active}
      where issuer='https://127.0.0.1:8443/realms/goldhealth' and client_id='gh-app'
      and tenant_id='ALPHA' and subject_id='${subject}' and active=${!active} returning 1`,
    );
    if (value !== "1") throw Error("Expected one membership change");
  }
  setActive(false);
  try {
    await check();
  } finally {
    setActive(true);
  }
}
