import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  age,
  full,
  gender,
  label,
  project,
  code,
  sensitive,
  type Patient,
} from "../../patient";
import { Button } from "../ui/Button";
import { Table } from "../ui/Table";
import { Tooltip } from "../ui/Tooltip";
import { Actions } from "./Actions";
import { Status, Card, Failure, usePatients } from "./shared";
const empty = "Chưa có thông tin";
function Line({ title, children }: { title: string; children: ReactNode }) {
  return (
    <dl className="grid gap-1 border-t py-3 md:grid-cols-3">
      <dt className="text-text-secondary">{title}</dt>
      <dd className="md:col-span-2">{children || empty}</dd>
    </dl>
  );
}
function period(p?: { start?: string | null; end?: string | null } | null) {
  return p ? [p.start ?? "…", p.end ?? "…"].join(" – ") : "";
}
function address(a: NonNullable<Patient["addresses"]>[number]) {
  return (
    [
      a.use,
      a.type,
      ...(a.line ?? []),
      a.city,
      a.district,
      a.state,
      a.postalCode,
      a.country,
      period(a.period),
    ]
      .filter(Boolean)
      .join(", ") || a.text
  );
}
function Phones({ items }: { items: Patient["telecoms"] }) {
  return (
    <>
      {items
        ?.slice()
        .sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity))
        .map((t, i) => (
          <Line
            key={i}
            title={[t.system, t.use, t.rank].filter(Boolean).join(" · ")}
          >
            {t.system === "phone" || t.system === "email" ? (
              <a
                href={
                  (t.system === "phone" ? "tel:" : "mailto:") +
                  encodeURIComponent(t.value ?? "")
                }
              >
                {t.value}
              </a>
            ) : (
              t.value
            )}{" "}
            {period(t.period)}
          </Line>
        ))}
    </>
  );
}
function Extra({ id, kind }: { id: string; kind: "audit" | "fhir" }) {
  const { api } = usePatients();
  const q = useQuery({
    queryKey: ["patient", id, kind],
    queryFn: async ({ signal }) =>
      kind === "audit"
        ? { events: await api.audit(id, signal) }
        : { json: JSON.stringify(await api.fhir(id, signal), null, 2) },
  });
  return (
    <Card title={kind === "audit" ? "Nhật ký" : "FHIR R4"}>
      {q.isPending ? (
        <p role="status">Đang tải…</p>
      ) : q.isError ? (
        <Failure error={q.error} retry={q.refetch} />
      ) : q.data.events ? (
        <ol>
          {q.data.events.length ? (
            q.data.events.map((e, i) => (
              <li key={i}>
                {e.timestamp} · {e.action} · {e.actorId}
              </li>
            ))
          ) : (
            <li>{empty}</li>
          )}
        </ol>
      ) : (
        <pre className="whitespace-pre-wrap">{q.data.json}</pre>
      )}
    </Card>
  );
}
export function Detail({ patient: p }: { patient: Patient }) {
  const { can, issuer } = usePatients(),
    r = project(p, issuer);
  const [extra, toggle] = useState<"audit" | "fhir">();
  const ids =
    p.identifiers?.filter((i) => can("read-sensitive") || !sensitive(i)) ?? [];
  const years = age(r);
  return (
    <>
      <header className="flex flex-wrap items-center gap-4 rounded-lg border bg-card p-6">
        <span
          aria-hidden
          className="grid size-control-lg place-items-center rounded-full bg-primary-subtle type-section text-text-link"
        >
          {r.displayName.slice(0, 1)}
        </span>
        <div className="grid gap-1">
          <h2>{r.displayName}</h2>
          <span className="type-data">{r.primaryIdentifier}</span>
          <p>
            {[
              gender[p.gender ?? ""],
              p.birthDate,
              years != null ? years + " tuổi" : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <Status row={r} />
        <div className="ml-auto">
          <Actions row={r} detail />
        </div>
      </header>
      {!p.active && (
        <p className="rounded-md bg-warning-50 p-4 text-warning-700">
          Hồ sơ đã ngừng hoạt động.
        </p>
      )}
      {r.deceased && (
        <p role="status">
          Bệnh nhân đã mất {p.deceased?.kind === "dateTime" && p.deceased.value}
        </p>
      )}
      <div className="grid min-w-0 gap-6 lg:grid-cols-2">
        <Card title="Thông tin cá nhân">
          {p.names.map((n, i) => (
            <Line key={i} title="Họ tên">
              {[
                ...(n.prefix ?? []),
                full(n),
                ...(n.suffix ?? []),
                period(n.period),
              ]
                .join(" ")
                .trim()}{" "}
              · {n.use || "—"}
            </Line>
          ))}
          <Line title="Giới tính">{gender[p.gender ?? ""]}</Line>
          <Line title="Ngày sinh">{p.birthDate}</Line>
          <Line title="Đã mất">
            {r.deceased == null ? "Chưa xác định" : r.deceased ? "Có" : "Không"}
          </Line>
          {can("read-sensitive") && (
            <Line title="Hôn nhân">{label(p.maritalStatus)}</Line>
          )}
          <Line title="Ngôn ngữ">
            {p.communications
              ?.map(
                (c) => label(c.language) + (c.preferred ? " (ưu tiên)" : ""),
              )
              .join(", ")}
          </Line>
        </Card>
        <Card title="Liên hệ">
          <Phones items={p.telecoms} />
          {p.addresses?.map((a, i) => (
            <Line key={i} title="Địa chỉ">
              {address(a)}
            </Line>
          ))}
          {!p.addresses?.length && !p.telecoms?.length && empty}
        </Card>
        <Card title="Định danh">
          {ids.length ? (
            <Table
              compact
              rows={ids}
              rowId={(i) => String(ids.indexOf(i))}
              label="Định danh"
              state="populated"
              total={ids.length}
              columns={[
                {
                  id: "value",
                  header: "Giá trị",
                  cell: ({ row: { original: i } }) => (
                    <>
                      {code(i)} · {i.value}
                    </>
                  ),
                },
                {
                  id: "system",
                  header: "Hệ thống",
                  cell: ({ row: { original: i } }) => (
                    <Tooltip label={i.system ?? "—"}>
                      <span tabIndex={0}>{i.system}</span>
                    </Tooltip>
                  ),
                },
                {
                  id: "use",
                  header: "Sử dụng",
                  cell: ({ row }) => (
                    <>
                      {row.original.use} {period(row.original.period)}
                    </>
                  ),
                },
              ]}
            />
          ) : (
            empty
          )}
        </Card>
        {can("read-sensitive") && (
          <Card title="Người liên hệ">
            {p.contacts?.length
              ? p.contacts.map((c, i) => (
                  <div key={i}>
                    <Line title="Họ tên">
                      {full(c.name)} {gender[c.gender ?? ""]}
                    </Line>
                    <Line title="Quan hệ">
                      {c.relationship?.map(label).join(", ")} {period(c.period)}
                    </Line>
                    <Phones items={c.telecoms} />
                    {c.address && (
                      <Line title="Địa chỉ">{address(c.address)}</Line>
                    )}
                  </div>
                ))
              : empty}
          </Card>
        )}
      </div>
      <div className="flex gap-3">
        {can("read-audit") && (
          <Button
            variant="secondary"
            aria-expanded={extra === "audit"}
            onClick={() => toggle(extra === "audit" ? undefined : "audit")}
          >
            Nhật ký
          </Button>
        )}
        <Button
          variant="secondary"
          aria-expanded={extra === "fhir"}
          onClick={() => toggle(extra === "fhir" ? undefined : "fhir")}
        >
          Xem FHIR
        </Button>
      </div>
      {extra && <Extra kind={extra} id={p.id} />}
    </>
  );
}
