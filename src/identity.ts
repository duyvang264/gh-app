import {
  InMemoryWebStorage,
  UserManager,
  WebStorageStateStore,
  type User,
} from "oidc-client-ts";
import { z } from "zod";
import type { Session } from "./rest";

const permissions = new Set(
  [
    "read",
    "search",
    "create",
    "update",
    "deactivate",
    "delete",
    "read-sensitive",
    "update-sensitive",
    "read-history",
    "read-audit",
  ].map((key) => "patient:" + key),
);

const claims = z.object({
  iss: z.string(),
  sub: z
    .string()
    .min(1)
    .refine((text) => text === text.trim()),
  typ: z.literal("Bearer"),
  azp: z.literal("gh-app"),
  tenant_id: z
    .string()
    .min(1)
    .refine((text) => text === text.trim()),
  aud: z.union([z.string(), z.array(z.string())]),
  exp: z.number().int(),
  iat: z.number().int(),
  resource_access: z.object({
    "gh-fhir-core": z.object({ roles: z.array(z.string()) }),
  }),
});

export function sessionFrom(user: User, issuer: string): Session {
  const parts = user.access_token.split(".");
  if (parts.length !== 3 || parts.some((part) => !part))
    throw Error("Invalid session");
  const payload = parts[1];
  const bytes = Uint8Array.from(
    atob(payload.replaceAll("-", "+").replaceAll("_", "/")),
    (c) => c.charCodeAt(0),
  );
  const data = claims.parse(JSON.parse(new TextDecoder().decode(bytes)));
  if (
    data.iss !== issuer ||
    user.profile.iss !== issuer ||
    data.sub !== user.profile.sub ||
    ![data.aud].flat().includes("gh-fhir-core") ||
    data.exp <= Date.now() / 1000 ||
    data.exp <= data.iat ||
    data.exp - data.iat > 300 ||
    data.iat > Date.now() / 1000 + 60
  ) {
    throw Error("Invalid session");
  }
  const roles = [
    ...new Set(
      data.resource_access["gh-fhir-core"].roles.filter((role) =>
        permissions.has(role),
      ),
    ),
  ].sort();
  if (!roles.length) throw Error("No Patient grants");
  return Object.freeze({
    principal: data.sub,
    tenantId: data.tenant_id,
    permissions: Object.freeze(roles),
    accessToken: user.access_token,
  });
}

export function manager(issuer: string) {
  const url = new URL(issuer);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !/^\/realms\/[^/]+$/.test(url.pathname)
  )
    throw Error("Invalid issuer");
  const callback = location.origin + "/oidc/callback";
  return new UserManager({
    authority: issuer,
    client_id: "gh-app",
    redirect_uri: callback,
    post_logout_redirect_uri: callback,
    response_type: "code",
    scope: "openid",
    automaticSilentRenew: false,
    monitorSession: false,
    accessTokenExpiringNotificationTimeInSeconds: 45,
    userStore: new WebStorageStateStore({ store: new InMemoryWebStorage() }),
    stateStore: new WebStorageStateStore({
      store: window.sessionStorage,
      prefix: "gh.oidc.",
    }),
    loadUserInfo: false,
    filterProtocolClaims: true,
    disablePKCE: false,
  });
}

export function mrnSystem(tenant: string) {
  const systems: Record<string, string | undefined> = {
    ALPHA: import.meta.env.VITE_MRN_SYSTEM_ALPHA,
    BETA: import.meta.env.VITE_MRN_SYSTEM_BETA,
  };
  const system = systems[tenant] ?? import.meta.env.VITE_MRN_SYSTEM;
  if (!system || !z.url().safeParse(system).success)
    throw Error("Missing MRN system");
  return system;
}
