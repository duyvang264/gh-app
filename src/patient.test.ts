import { it, expect } from "vitest";
import { fixture, id } from "./fixture";
import { patients } from "./rest";
import { age, project, writable, type Patient } from "./patient";
import { validDate, errors, dtoPath } from "./validation";

const signal = new AbortController().signal;
it("preserves precision and separates age from lifecycle", () => {
  const now = "2026-05-10";
  expect(age({ birthDate: "2000-05-11" }, now)).toBe(25);
  expect(age({ birthDate: "2000-05-10" }, now)).toBe(26);
  expect(age({ birthDate: "2000-05" }, now)).toBeUndefined();
  expect(age({ birthDate: "2000-05-10", deceased: true }, now)).toBeUndefined();
  expect(validDate("2000-02-29")).toBe(true);
  expect(validDate("2025-02-29")).toBe(false);
  expect(validDate("2025-13")).toBe(false);
});
it("maps nested FHIR paths, validates repeated fields and rejects reserved issuer", () => {
  expect(dtoPath("Patient.contact[0].telecom[1].value")).toBe(
    "contacts.0.telecoms.1.value",
  );
  const issues = errors(
    {
      names: [{ family: "A" }],
      identifiers: [{ system: "urn:test", value: "1" }],
      contacts: [{ telecoms: [{ system: "email", value: "broken" }] }],
      telecoms: [{ rank: 0, period: { start: "2025", end: "2020" } }],
    },
    "urn:test",
    false,
  );
  expect(Object.keys(issues)).toEqual(
    expect.arrayContaining([
      "identifiers.0.system",
      "contacts.0.telecoms.0.value",
      "telecoms.0.period.end",
      "telecoms.0.rank",
    ]),
  );
});
it("selects MRN by issuer and MR, excludes protected fields from replacement", async () => {
  const f = fixture("ALPHA"),
    api = patients(f.session, f.transport);
  const original = await api.detail(id, signal);
  const p: Patient = {
    ...original,
    active: false,
    identifiers: [
      { typeCode: "MR", system: "urn:else", value: "other" },
      { typeCode: "PPN", value: "private" },
      ...original.identifiers!,
    ],
  };
  expect(project(p, f.issuer).primaryIdentifier).toBe("MRN-00000001");
  const data = writable(p, f.issuer, (g) => g === "read-sensitive");
  expect(data.identifiers).toEqual([
    { typeCode: "MR", system: "urn:else", value: "other" },
    original.identifiers![1],
  ]);
  for (const field of ["active", "version", "contacts", "maritalStatus", "id"])
    expect(data).not.toHaveProperty(field);
});
it("preserves inactive state on ordinary edit, rejects stale versions and soft deletes", async () => {
  const f = fixture("ALPHA"),
    api = patients(f.session, f.transport);
  const original = await api.detail(id, signal),
    row = project(original, f.issuer);
  await api.change(row, "deactivate", "demo", signal);
  await expect(api.change(row, "activate", "", signal)).rejects.toMatchObject({
    kind: "conflict",
  });
  const inactive = await api.detail(id, signal);
  await api.save(
    { ...writable(inactive, f.issuer, () => true), birthDate: "2001-05" },
    signal,
    inactive,
  );
  const edited = await api.detail(id, signal);
  expect(edited).toMatchObject({
    active: false,
    birthDate: "2001-05",
    version: 3,
  });
  await api.change(project(edited, f.issuer), "activate", "", signal);
  await api.change(
    project(await api.detail(id, signal), f.issuer),
    "delete",
    "",
    signal,
  );
  await expect(api.detail(id, signal)).rejects.toMatchObject({ status: 404 });
});
it("keeps fixture stores separate and warns on external identifier only", async () => {
  const a = fixture("ALPHA"),
    b = fixture("BETA");
  const api = patients(a.session, a.transport);
  const record = await api.detail(id, signal);
  const draft = { names: [{ family: "Demo" }], telecoms: record.telecoms };
  expect((await api.save(draft, signal)).warnings).toEqual([]);
  expect(
    (
      await api.save(
        { ...draft, identifiers: record.identifiers?.slice(1) },
        signal,
      )
    ).warnings,
  ).toHaveLength(1);
  expect(
    (await patients(b.session, b.transport).list(signal)).page.totalElements,
  ).toBe(24);
});
it("guards direct access and separates absent from false filters", async () => {
  const f = fixture("ALPHA", ["read", "search"]);
  const api = patients(f.session, f.transport);
  const p = await api.detail(id, signal);
  expect(p.contacts).toBeUndefined();
  await expect(api.audit(id, signal)).rejects.toMatchObject({ status: 403 });
  await expect(
    api.change(project(p, f.issuer), "delete", "", signal),
  ).rejects.toMatchObject({ status: 403 });
  expect(
    (await api.list(signal, new URLSearchParams({ deceased: "false" }))).page
      .totalElements,
  ).toBe(0);
  expect(
    (await api.list(signal, new URLSearchParams({ active: "false" }))).page
      .totalElements,
  ).toBe(1);
});

it("requires a host for telecom URLs while preserving absolute identifier URIs", () => {
  const draft = {
    names: [{ family: "Synthetic" }],
    identifiers: [{ system: "urn:example:external", value: "X" }],
    telecoms: [
      { system: "url" as const, value: "mailto:synthetic@example.invalid" },
    ],
  };
  expect(errors(draft, "urn:mrn", false)).toHaveProperty("telecoms.0.value");
  expect(
    errors(
      {
        ...draft,
        telecoms: [{ system: "url", value: "https://example.invalid" }],
      },
      "urn:mrn",
      false,
    ),
  ).toEqual({});
});
