import type { Session } from "./rest";
import { detail, project, reserved, sensitive, type Patient } from "./patient";
export const id = "00000000-0000-4000-8000-000000000001";
const fold = (v?: string | null) =>
  (v ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("đ", "d");
export function fixture(
  tenantId: "ALPHA" | "BETA",
  grants = [
    "read",
    "search",
    "create",
    "update",
    "deactivate",
    "delete",
    "read-sensitive",
    "update-sensitive",
    "read-audit",
  ],
) {
  const session: Session = {
    principal: "demo",
    tenantId,
    permissions: grants.map((g) => "patient:" + g),
    accessToken: "fixture-only",
  };
  const issuer =
    "https://example.org/id/mrn/issuer-" + (tenantId === "ALPHA" ? "a" : "b");
  const mrn = (n: number) => ({
    system: issuer,
    typeCode: "MR",
    value: "MRN-" + String(n).padStart(8, "0"),
  });
  let sequence = 24;
  const records: Patient[] = Array.from({ length: sequence }, (_, i) => ({
    id: id.slice(0, -3) + String(i + 1).padStart(3, "0"),
    active: i !== 2,
    version: 1,
    names: [
      {
        use: "official",
        family: i
          ? "Mẫu " + tenantId.slice(0, 1) + " " + String(i).padStart(2, "0")
          : "Mẫu " + tenantId.slice(0, 1),
        given: i ? ["An"] : [],
      },
    ],
    gender: i % 2 ? "male" : "female",
    birthDate: i === 0 ? "2000" : i === 3 ? "2004-01" : "1991-03-12",
    deceased: i === 4 ? { kind: "boolean", value: true } : null,
    identifiers: [
      mrn(i + 1),
      {
        system: "https://example.org/id/demo",
        value: "DEMO-" + i,
        typeCode: "PI",
      },
    ],
    telecoms: [{ system: "phone", value: "00000001" + String(i % 10) }],
    addresses: [{ city: i % 2 ? "Huế" : "Hà Nội", country: "VN" }],
    communications: [
      {
        language: { coding: [{ system: "urn:ietf:bcp:47", code: "vi" }] },
        preferred: true,
      },
    ],
    contacts: [{ name: { family: "Người liên hệ mẫu" } }],
    lastUpdated: "2026-12-29T00:00:00Z",
  }));
  const events = new Map<
    string,
    { action: string; timestamp: string; actorId: string }[]
  >();
  const can = (g: string) => session.permissions.includes("patient:" + g);
  const visible = (p: Patient) =>
    can("read-sensitive")
      ? p
      : {
          ...p,
          contacts: undefined,
          maritalStatus: undefined,
          identifiers: p.identifiers?.filter((i) => !sensitive(i)),
        };
  const fail = (status: number, code = "forbidden") =>
    Response.json({ errors: [{ code }] }, { status });
  const transport: typeof fetch = async (url, init) => {
    init?.signal?.throwIfAborted();
    const { pathname, searchParams: q } = new URL(
      String(url),
      "https://example.org",
    );
    const method = init?.method ?? "GET",
      headers = new Headers(init?.headers);
    const match = pathname.match(
      /^\/(api\/v1\/patients|fhir\/Patient)(?:\/([\w-]+))?(?:\/(activate|deactivate|audit))?$/,
    );
    if (!match) return fail(404);
    const [, route, key, op] = match;
    const item = records.find((r) => r.id === key);
    if (method === "GET") {
      if (
        !can("read") ||
        (!key && !can("search")) ||
        (op === "audit" && !can("read-audit"))
      )
        return fail(403);
      if (key) {
        if (!item) return fail(404);
        const p = visible(item);
        if (op === "audit") return Response.json(events.get(key) ?? []);
        if (route === "fhir/Patient")
          return Response.json({
            resourceType: "Patient",
            id: p.id,
            name: p.names,
            active: p.active,
            gender: p.gender,
            birthDate: p.birthDate,
            telecom: p.telecoms,
            address: p.addresses,
            identifier: p.identifiers?.map(({ value, system }) => ({
              value,
              system,
            })),
          });
        return Response.json(p);
      }
      const filtered = records.map(visible).filter((p) => {
        const row = project(p, issuer);
        const begins = (s: string | null | undefined, v: string) =>
          fold(s).startsWith(fold(v));
        return [...q].every(([k, v]) => {
          switch (k) {
            case "q":
              return [
                ...p.names.flatMap((n) => [
                  n.family,
                  n.text,
                  ...(n.given ?? []),
                ]),
                ...(p.identifiers?.map((i) => i.value) ?? []),
                ...(p.telecoms?.map((t) => t.value) ?? []),
              ].some((s) => begins(s, v));
            case "family":
              return p.names.some((n) => begins(n.family, v));
            case "given":
              return p.names.some((n) => n.given?.some((g) => begins(g, v)));
            case "identifier":
              return p.identifiers?.some(
                (i) => i.value === v || i.system + "|" + i.value === v,
              );
            case "city":
            case "postalCode":
            case "country":
              return p.addresses?.some((a) => begins(a[k], v));
            case "language":
              return p.communications?.some((c) =>
                c.language.coding?.some((l) => l.code === v),
              );
            case "birthDateFrom":
              return p.birthDate && p.birthDate >= v;
            case "birthDateTo":
              return p.birthDate && p.birthDate <= v;
            case "active":
            case "gender":
            case "birthDate":
            case "deceased":
              return String(row[k]) === v;
            default:
              return true;
          }
        });
      });
      for (const spec of q.getAll("sort").reverse()) {
        const [field, direction] = spec.split(",");
        const value = (p: Patient) =>
          field === "given"
            ? p.names[0]?.given?.join(" ")
            : field === "family"
              ? p.names[0]?.family
              : field === "birthDate"
                ? p.birthDate
                : p.lastUpdated;
        filtered.sort(
          (a, b) =>
            fold(value(a)).localeCompare(fold(value(b))) *
            (direction === "desc" ? -1 : 1),
        );
      }
      const number = Number(q.get("page")),
        size = Number(q.get("size") || 20);
      return Response.json({
        content: filtered
          .slice(number * size, (number + 1) * size)
          .map((p) => project(p, issuer)),
        page: {
          number,
          size,
          totalElements: filtered.length,
          totalPages: Math.ceil(filtered.length / size),
        },
      });
    }
    const del = method === "DELETE";
    if (!can(del ? "delete" : op ? "deactivate" : key ? "update" : "create"))
      return fail(403);
    if (key && !item) return fail(404);
    if (item && headers.get("If-Match") !== 'W/"' + item.version + '"')
      return fail(409, "GH-PAT-004");
    const body = JSON.parse(String(init?.body ?? "{}"));
    const now = new Date().toISOString();
    if (del && item) {
      if (item.id === id.slice(0, -1) + "3") return fail(409, "GH-PAT-053");
      records.splice(records.indexOf(item), 1);
      return new Response(null, { status: 204 });
    }
    const next = detail.parse({
      ...(op ? { ...item, active: op === "activate" } : body),
      id: key ?? crypto.randomUUID(),
      active: op ? op === "activate" : (item?.active ?? true),
      version: (item?.version ?? 0) + 1,
      lastUpdated: now,
    });
    if (!op) {
      const ids = next.identifiers ?? [];
      if (ids.some((i) => i.system === issuer)) return fail(400, "GH-PAT-055");
      if (!can("update-sensitive") || !can("read-sensitive")) {
        if (next.contacts || next.maritalStatus || ids.some(sensitive))
          return fail(403);
        next.contacts = item?.contacts;
        next.maritalStatus = item?.maritalStatus;
        ids.push(...(item?.identifiers?.filter(sensitive) ?? []));
      }
      next.identifiers = [
        item?.identifiers?.find((i) => reserved(i, issuer)) ?? mrn(++sequence),
        ...ids,
      ];
    }
    const duplicate =
      !op &&
      visible(next).identifiers?.some((i) =>
        records.some(
          (p) =>
            p.id !== key &&
            visible(p).identifiers?.some(
              (j) => j.value === i.value && i.system === j.system,
            ),
        ),
      );
    if (item) records[records.indexOf(item)] = next;
    else records.push(next);
    events.set(next.id, [
      { timestamp: now, actorId: "demo", action: op ?? method },
      ...(events.get(next.id) ?? []),
    ]);
    return Response.json(
      {
        ...(can("read") ? visible(next) : {}),
        warnings: duplicate && can("read") ? [{ code: "duplicate" }] : [],
      },
      { status: key ? 200 : 201 },
    );
  };
  return { session, transport, issuer };
}
