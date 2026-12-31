import { z } from "zod";

const str = z.string().nullish();
const concept = z.object({
  text: str,
  coding: z
    .array(
      z.object({
        system: str,
        code: str,
        display: str,
        version: str,
        userSelected: z.boolean().nullish(),
      }),
    )
    .nullish(),
});
const period = z.object({ start: str, end: str }).nullish();
const strings = z.array(z.string()).nullish();
const name = z.object({
  text: str,
  use: str,
  family: str,
  given: strings,
  prefix: strings,
  suffix: strings,
  period,
});
const telecom = z.object({
  system: str,
  value: str,
  use: str,
  rank: z.number().nullish(),
  period,
});
const address = z.object({
  use: str,
  type: str,
  text: str,
  line: strings,
  city: str,
  district: str,
  state: str,
  postalCode: str,
  country: str,
  period,
});
const identifier = z.object({
  use: str,
  typeCode: str,
  type: concept.nullish(),
  system: str,
  value: str,
  period,
});
const death = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("boolean"), value: z.boolean() }),
  z.object({ kind: z.literal("dateTime"), value: z.string() }),
]);
export const issue = z.object({ code: z.string(), field: str });
const base = z.object({
  id: z.uuid(),
  active: z.boolean(),
  lastUpdated: str,
  gender: str,
  birthDate: str,
});
export const detail = base.extend({
  version: z.number().int().positive(),
  names: z.array(name),
  identifiers: z.array(identifier).nullish(),
  telecoms: z.array(telecom).nullish(),
  addresses: z.array(address).nullish(),
  communications: z
    .array(z.object({ language: concept, preferred: z.boolean().nullish() }))
    .nullish(),
  contacts: z
    .array(
      z.object({
        relationship: z.array(concept).nullish(),
        name: name.nullish(),
        telecoms: z.array(telecom).nullish(),
        address: address.nullish(),
        gender: str,
        period,
      }),
    )
    .nullish(),
  maritalStatus: concept.nullish(),
  deceased: death.nullish(),
  warnings: z.array(issue).nullish(),
});
export const summary = base.extend({
  version: z.number().int().positive().nullish(),
  displayName: z.string(),
  primaryIdentifier: str,
  primaryPhone: str,
  primaryEmail: str,
  city: str,
  deceased: z.boolean().nullish(),
});
export const list = z.object({
  content: z.array(summary),
  page: z.object({
    number: z.number(),
    size: z.number(),
    totalElements: z.number(),
    totalPages: z.number(),
  }),
});
export type Patient = z.infer<typeof detail>;
export type Row = z.infer<typeof summary>;
export type Draft = Omit<
  Patient,
  "id" | "version" | "active" | "lastUpdated" | "warnings"
>;
export type Can = (action: string) => boolean;
export const gender: Record<string, string> = {
  male: "Nam",
  female: "Nữ",
  other: "Khác",
  unknown: "Không rõ",
};
export function label(c?: z.infer<typeof concept> | null) {
  return c?.text || c?.coding?.[0]?.display || c?.coding?.[0]?.code;
}
export function full(n?: z.infer<typeof name> | null) {
  return (
    [n?.family, n?.given?.join(" ")].filter(Boolean).join(", ") || n?.text || ""
  );
}
type Identifier = z.infer<typeof identifier>;
export const code = (i: Identifier) => i.typeCode || i.type?.coding?.[0]?.code;
export const reserved = (i: Identifier, issuer: string) =>
  i.system === issuer && code(i) === "MR";
export const sensitive = (i: Identifier) =>
  [i.typeCode, ...(i.type?.coding?.map((c) => c.code) ?? [])].some(
    (c) =>
      c &&
      [
        "NI",
        "SS",
        "PPN",
        "DL",
        "NATIONAL-ID",
        "SSN",
        "PASSPORT",
        "LICENCE",
        "LICENSE",
      ].includes(c.toUpperCase()),
  );
export function project(p: Patient, issuer: string): Row {
  const first = (system: string) =>
    p.telecoms
      ?.filter((t) => t.system === system)
      .sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity))[0]?.value;
  return {
    id: p.id,
    version: p.version,
    active: p.active,
    gender: p.gender,
    lastUpdated: p.lastUpdated,
    birthDate: p.birthDate,
    displayName: full(
      p.names.find((n) => n.use === "official") ??
        p.names.find((n) => n.use === "usual") ??
        p.names[0],
    ),
    primaryIdentifier: p.identifiers?.find((i) => reserved(i, issuer))?.value,
    primaryPhone: first("phone"),
    primaryEmail: first("email"),
    city: (p.addresses?.find((a) => a.use === "home") ?? p.addresses?.[0])
      ?.city,
    deceased:
      p.deceased?.kind === "dateTime" ? true : (p.deceased?.value ?? null),
  };
}
export function today() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
}
export function age(p: Pick<Row, "birthDate" | "deceased">, now = today()) {
  const d = p.birthDate;
  if (p.deceased || !d || !z.iso.date().safeParse(d).success || d > now) return;
  return +now.slice(0, 4) - +d.slice(0, 4) - Number(now.slice(5) < d.slice(5));
}
export function writable(p: Patient, issuer: string, can: Can): Draft {
  const {
    names,
    birthDate,
    gender,
    deceased,
    addresses,
    communications,
    telecoms,
  } = p;
  const permitted = can("read-sensitive") && can("update-sensitive");
  return {
    names,
    birthDate,
    gender,
    deceased,
    addresses,
    communications,
    telecoms,
    identifiers: p.identifiers?.filter(
      (i) => !reserved(i, issuer) && (permitted || !sensitive(i)),
    ),
    ...(permitted
      ? { contacts: p.contacts, maritalStatus: p.maritalStatus }
      : {}),
  };
}
