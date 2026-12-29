import type { Session } from "./rest";
export const id = "00000000-0000-4000-8000-000000000001";
export function fixture(tenantId: "ALPHA" | "BETA") {
  const session: Session = {
    principal: "demo",
    tenantId,
    permissions: [
      "patient:read",
      "patient:search",
      "patient:create",
      "patient:update",
    ],
    accessToken: "fixture-only",
  };
  const common = {
    id,
    version: 1,
    active: true,
    lastUpdated: "2026-12-29T00:00:00Z",
    gender: "unknown",
    birthDate: "2000",
    deceased: null,
  };
  const text = tenantId === "ALPHA" ? "Mẫu A" : "Mẫu B";
  const transport: typeof fetch = async (url, init) => {
    init?.signal?.throwIfAborted();
    switch (String(url)) {
      case "/api/v1/patients":
        return Response.json({
          content: [{ ...common, displayName: text }],
          page: { number: 0, size: 20, totalElements: 1, totalPages: 1 },
        });
      case "/api/v1/patients/" + id:
        return Response.json({ ...common, names: [{ text }], warnings: [] });
      default:
        return new Response(null, { status: 404 });
    }
  };
  return { session, transport };
}
