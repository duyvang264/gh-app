import { z } from "zod";

export type Session = Readonly<{
  principal: string;
  tenantId: string;
  permissions: readonly string[];
  accessToken: string;
}>;

const identity = z.object({
  id: z.uuid(),
  version: z.number().int().positive(),
  active: z.boolean(),
});
const issue = z.object({ code: z.string(), field: z.string().optional() });
const detail = identity.extend({
  names: z.array(
    z.object({ text: z.string().nullish(), family: z.string().nullish() }),
  ),
  warnings: z.array(issue).optional(),
});
const list = z.object({
  content: z.array(identity.extend({ displayName: z.string() })),
  page: z.object({ totalElements: z.number() }),
});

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
) {
  if (!/^\/(?:[\w-]+\/)*[\w-]+$/.test(base))
    throw new Error("Expected same-origin API path");
  async function get(path: string, signal: AbortSignal) {
    const response = await transport(base + "/patients" + path, {
      signal,
      cache: "no-store",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + session.accessToken,
        Accept: "application/json, application/problem+json",
      },
    });
    if (!response.ok) {
      const problem = z
        .object({ errors: z.array(issue) })
        .safeParse(await response.json().catch(() => null));
      throw new RestError(response.status, problem.data?.errors);
    }
    return response.json();
  }
  return {
    list: async (signal: AbortSignal) => list.parse(await get("", signal)),
    detail: async (id: string, signal: AbortSignal) => {
      if (!z.uuid().safeParse(id).success) throw new RestError(404);
      const record = detail.parse(await get("/" + id, signal));
      if (record.id !== id) throw new RestError(404);
      return record;
    },
  };
}
