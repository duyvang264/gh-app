import { expect, it } from "vitest";
import type { User } from "oidc-client-ts";
import { sessionFrom } from "./identity";

const issuer = "https://issuer.example.invalid/realms/goldhealth";
const now = Math.floor(Date.now() / 1000);
function session(overrides: Record<string, unknown> = {}) {
  const profile = { iss: issuer, sub: "synthetic" };
  const payload = {
    ...profile,
    aud: ["gh-fhir-core"],
    typ: "Bearer",
    azp: "gh-app",
    tenant_id: "ALPHA",
    exp: now + 300,
    iat: now,
    resource_access: {
      "gh-fhir-core": { roles: ["patient:read", "patient:read", "ignored"] },
    },
    ...overrides,
  };
  const user = {
    profile,
    access_token: "test." + btoa(JSON.stringify(payload)) + ".test",
  } as User;
  return sessionFrom(user, issuer);
}
it("projects only recognized roles for the authenticated tenant", () => {
  const result = session();
  expect(result).toMatchObject({
    principal: "synthetic",
    tenantId: "ALPHA",
    permissions: ["patient:read"],
  });
  expect(Object.isFrozen(result) && Object.isFrozen(result.permissions)).toBe(
    true,
  );
});
it.each([
  { iss: "other" },
  { sub: "other" },
  { tenant_id: "" },
  { tenant_id: " ALPHA" },
  { tenant_id: undefined },
  { aud: "elsewhere" },
  { azp: "another-client" },
  { typ: "ID" },
  { exp: now - 1 },
  { exp: now + 301 },
  { resource_access: { "gh-fhir-core": { roles: ["ignored"] } } },
])("rejects an unusable grant or claim set %j", (overrides) =>
  expect(() => session(overrides)).toThrow(),
);
