import { z } from "zod";

export type Session = Readonly<{
  principal: string;
  tenantId: string;
  permissions: readonly string[];
  accessToken: string;
}>;

import { issue, detail, list, type Draft, type Row } from "./patient";
export type Operation = "activate" | "deactivate" | "delete";
export type Api = ReturnType<typeof patients>;
export class RestError extends Error {
  constructor(
    readonly status: number,
    readonly errors: z.infer<typeof issue>[] = [],
  ) {
    super("Patient REST");
  }
  get kind() {
    if (this.status === 401) return "login";
    if (this.status === 403) return "denied";
    if (this.status === 404) return "missing";
    if (this.errors.some((e) => e.code === "GH-PAT-004")) return "conflict";
    return "failure";
  }
}

export function patients(
  session: Session,
  transport: typeof fetch = fetch,
  base = import.meta.env.VITE_API_BASE_URL ?? "/api/v1",
  onDenied?: (status: number) => void,
) {
  if (!/^\/(?:[\w-]+\/)*[\w-]+$/.test(base))
    throw new Error("Expected same-origin API path");
  async function get(
    path: string,
    signal: AbortSignal,
    method = "GET",
    body?: unknown,
    version?: number,
    fhir = false,
  ) {
    const token = session.accessToken;
    if (!token || signal.aborted) throw new RestError(401);
    const response = await transport(
      (fhir ? "/fhir/Patient" : base + "/patients") + path,
      {
        signal,
        method,
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: "no-store",
        redirect: "error",
        headers: {
          Authorization: "Bearer " + token,
          Accept: fhir
            ? "application/fhir+json"
            : "application/json, application/problem+json",
          ...(version ? { "If-Match": 'W/"' + version + '"' } : {}),
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        },
      },
    );
    if (!response.ok) {
      if (
        !signal.aborted &&
        (response.status === 401 || response.status === 403)
      )
        onDenied?.(response.status);
      const problem = z
        .object({ errors: z.array(issue) })
        .safeParse(await response.json().catch(() => null));
      throw new RestError(response.status, problem.data?.errors);
    }
    return response.status === 204 ? null : response.json();
  }
  return {
    list: async (signal: AbortSignal, params = new URLSearchParams()) =>
      list.parse(await get(params.size ? "?" + params : "", signal)),
    audit: async (id: string, signal: AbortSignal) =>
      z
        .array(
          z.object({
            timestamp: z.string(),
            actorId: z.string().optional(),
            action: z.string(),
          }),
        )
        .parse(await get("/" + z.uuid().parse(id) + "/audit", signal)),
    fhir: async (id: string, signal: AbortSignal) =>
      get("/" + z.uuid().parse(id), signal, "GET", undefined, undefined, true),
    save: async (
      data: Draft,
      signal: AbortSignal,
      existing?: { id: string; version: number },
    ) => {
      const response = await get(
        existing ? "/" + z.uuid().parse(existing.id) : "",
        signal,
        existing ? "PUT" : "POST",
        data,
        existing?.version,
      );
      if (!session.permissions.includes("patient:read"))
        return {
          warnings: z
            .object({ warnings: z.array(issue).optional() })
            .safeParse(response).data?.warnings,
          id: undefined,
        };
      const saved = detail.parse(response);
      if (existing && saved.id !== existing.id) throw new RestError(404);
      return saved;
    },
    change: async (
      row: Row,
      op: Operation,
      reason: string,
      signal: AbortSignal,
    ) => {
      if (!row.version) throw new RestError(409, [{ code: "GH-PAT-004" }]);
      await get(
        "/" + z.uuid().parse(row.id) + (op === "delete" ? "" : "/" + op),
        signal,
        op === "delete" ? "DELETE" : "POST",
        reason.trim() ? { reason: reason.trim() } : undefined,
        row.version,
      );
    },
    detail: async (id: string, signal: AbortSignal) => {
      if (!z.uuid().safeParse(id).success) throw new RestError(404);
      const record = detail.parse(await get("/" + id, signal));
      if (record.id !== id) throw new RestError(404);
      return record;
    },
  };
}
