import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Search, Plus, X } from "lucide-react";
import { Table } from "../ui/Table";
import { Button } from "../ui/Button";
import { FormField } from "../ui/FormField";
import { Input } from "../ui/Input";
import { age, gender, type Row } from "../../patient";
import { Failure, Status, control, usePatients } from "./shared";
import { Actions } from "./Actions";
import { Link } from "react-router-dom";
import { RestError } from "../../rest";

const labels: Record<string, string> = {
  q: "Tìm bệnh nhân",
  active: "Trạng thái hồ sơ",
  gender: "Giới tính",
  birthDate: "Ngày sinh",
  birthDateFrom: "Sinh từ",
  birthDateTo: "Đến ngày",
  deceased: "Đã mất",
  identifier: "Định danh",
  family: "Họ",
  given: "Tên",
  phone: "Điện thoại",
  email: "Email",
  city: "Thành phố",
  postalCode: "Mã bưu chính",
  country: "Quốc gia",
  language: "Ngôn ngữ (BCP-47)",
};
const options: Record<string, Record<string, string>> = {
  gender,
  active: { true: "Đang hoạt động", false: "Ngừng hoạt động" },
  deceased: { true: "Có", false: "Không" },
};
export const initial = {
  page: 0,
  size: 20,
  sort: { id: "family", desc: false },
  values: {} as Record<string, string>,
  range: false,
  more: false,
};
type Filters = typeof initial;
export function Registry({
  filters: f,
  set,
}: {
  filters: Filters;
  set: Dispatch<SetStateAction<Filters>>;
}) {
  const { api, can } = usePatients(),
    nav = useNavigate();
  const sensitive = can("read-sensitive");
  const [term, setTerm] = useState(f.values.q ?? "");
  useEffect(() => {
    const timer = setTimeout(() => setTerm(f.values.q?.trim() ?? ""), 300);
    return () => clearTimeout(timer);
  }, [f.values.q]);
  const { q = "", birthDateFrom: from, birthDateTo: to } = f.values;
  const invalid = !!(from || to) && (!from || !to || from > to);
  const short = q.trim().length === 1;
  const active = Object.entries(f.values).filter(
    ([key, v]) =>
      v?.trim() && (sensitive || !["q", "identifier"].includes(key)),
  );
  const params = new URLSearchParams({
    page: String(f.page),
    size: String(f.size),
  });
  for (const [key, value] of active)
    if (key !== "q") params.set(key, value.trim());
  if (term && sensitive) params.set("q", term);
  for (const k of f.sort.id === "family" ? ["family", "given"] : [f.sort.id])
    params.append("sort", k + "," + (f.sort.desc ? "desc" : "asc"));
  const pending = term !== q.trim();
  const query = useQuery({
    queryKey: ["patient", "list", params.toString()],
    queryFn: ({ signal }) => api.list(signal, params),
    enabled: !pending && !invalid && !short,
  });
  const total = query.data?.page.totalElements ?? 0;
  useEffect(() => {
    if (query.data && f.page > 0 && !query.data.content.length)
      set((old) => ({
        ...old,
        page: Math.max(0, query.data.page.totalPages - 1),
      }));
  }, [query.data, f.page, set]);
  const change = (key: string, value: string) =>
    set({ ...f, page: 0, values: { ...f.values, [key]: value } });
  const field = (k: string) => (
    <FormField
      key={k}
      label={labels[k]}
      error={
        k === "q" && short
          ? "Nhập ít nhất 2 ký tự"
          : k === "birthDateTo" && invalid
            ? "Nhập đủ hai ngày theo thứ tự"
            : undefined
      }
    >
      {(c) => {
        const props = {
          ...c,
          value: f.values[k] ?? "",
          onChange: (
            e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
          ) => change(k, e.target.value),
        };
        if (options[k])
          return (
            <select {...props} className={control}>
              <option value="">Tất cả</option>
              {Object.entries(options[k]).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          );
        if (k.startsWith("birthDate"))
          return <input {...props} type="date" className={control} />;
        if (k === "q")
          return (
            <div className="relative">
              <Search
                className="absolute left-3 top-3 size-icon-sm"
                aria-hidden
              />
              <Input
                {...props}
                placeholder="Tên, MRN, điện thoại hoặc email"
                className="px-10"
              />
              {q && (
                <Button
                  iconLabel="Xóa tìm kiếm"
                  className="absolute right-0"
                  onClick={() => change("q", "")}
                >
                  <X />
                </Button>
              )}
            </div>
          );
        return <Input {...props} />;
      }}
    </FormField>
  );
  const reset = () => set(initial);
  const unavailable = invalid || short || pending;
  const rows = unavailable ? [] : (query.data?.content ?? []);
  const state =
    unavailable || query.isPending
      ? "loading"
      : query.isError
        ? "error"
        : rows.length
          ? "populated"
          : active.length
            ? "noResults"
            : "empty";
  return (
    <div className="grid min-w-0 gap-6">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1>Bệnh nhân</h1>
          {!unavailable && query.data && !query.error && (
            <p className="text-text-secondary">
              {total} {active.length ? "kết quả" : "bệnh nhân"}
            </p>
          )}
        </div>
        {can("create") && (
          <Button
            className="hidden md:inline-flex"
            onClick={() => nav("/patients/new")}
          >
            <Plus />
            Thêm bệnh nhân
          </Button>
        )}
      </header>
      <div className="grid items-end gap-3 md:grid-cols-2 lg:grid-cols-6 lg:[&>*:first-child]:col-span-2">
        {sensitive ? field("q") : field("family")}
        <div className="hidden lg:contents">
          {field("active")}
          {field("gender")}
          {!f.range && field("birthDate")}
        </div>
        <Button
          variant="secondary"
          aria-expanded={f.more}
          onClick={() => set({ ...f, more: !f.more })}
        >
          Bộ lọc {f.more ? "↑" : "↓"}
        </Button>
      </div>
      {f.more && (
        <div className="grid items-end gap-4 rounded-lg border bg-card p-4 md:grid-cols-3 lg:grid-cols-4">
          <div className="contents lg:hidden">
            {field("active")}
            {field("gender")}
            {!f.range && field("birthDate")}
          </div>
          {[
            ...(sensitive ? ["identifier", "family"] : []),
            "given",
            "deceased",
            "phone",
            "email",
            "city",
            "postalCode",
            "country",
            "language",
          ].map(field)}
          <label className="flex min-h-control-md items-center gap-2">
            <input
              type="checkbox"
              checked={f.range}
              onChange={() =>
                set({
                  ...f,
                  page: 0,
                  range: !f.range,
                  values: {
                    ...f.values,
                    birthDate: "",
                    birthDateFrom: "",
                    birthDateTo: "",
                  },
                })
              }
            />
            Khoảng ngày sinh
          </label>
          {f.range && ["birthDateFrom", "birthDateTo"].map(field)}
        </div>
      )}
      {!!active.length && (
        <div className="flex flex-wrap items-center gap-2">
          {active.map(([k, v]) => (
            <Button
              key={k}
              variant="ghost"
              size="sm"
              className="rounded-full bg-muted"
              onClick={() => change(k, "")}
            >
              {labels[k]} · {options[k]?.[v] ?? v} ×
            </Button>
          ))}
          <Button variant="ghost" onClick={reset}>
            Xóa bộ lọc
          </Button>
        </div>
      )}
      {invalid || short ? (
        <p role="alert">Kiểm tra điều kiện tìm kiếm.</p>
      ) : query.error instanceof RestError && query.error.status < 500 ? (
        <Failure error={query.error} />
      ) : (
        <Table<Row>
          rows={rows}
          label="Danh sách bệnh nhân"
          total={total}
          state={state}
          rowId={(r) => r.id}
          onRetry={query.refetch}
          onRow={(r) => nav("/patients/" + r.id)}
          sorting={[f.sort]}
          onSortingChange={(update) =>
            set({
              ...f,
              page: 0,
              sort:
                (typeof update === "function" ? update([f.sort]) : update)[0] ??
                initial.sort,
            })
          }
          columns={[
            {
              id: "family",
              header: "Bệnh nhân",
              accessorKey: "displayName",
              sortDescFirst: false,
              cell: ({ row: { original: r } }) => (
                <div className="grid gap-1">
                  <Link
                    className="no-underline hover:underline"
                    to={"/patients/" + r.id}
                  >
                    {r.displayName || "Xem hồ sơ"}
                  </Link>
                  <span className="type-data text-text-secondary">
                    {r.primaryIdentifier}
                  </span>
                  <details className="hidden md:max-lg:block">
                    <summary className="cursor-pointer py-2">Chi tiết</summary>
                    {r.birthDate} · {gender[r.gender ?? ""]}
                    <br />
                    {r.primaryPhone} · {r.city}
                  </details>
                </div>
              ),
            },
            {
              id: "birthDate",
              header: "Tuổi / Giới tính · Ngày sinh",
              accessorKey: "birthDate",
              sortDescFirst: false,
              detail: true,
              cell: ({ row: { original: r } }) => (
                <>
                  {[age(r), gender[r.gender ?? ""]]
                    .filter((v) => v != null)
                    .join(" · ")}
                  <div className="type-data text-text-secondary">
                    {r.birthDate}
                  </div>
                </>
              ),
            },
            {
              id: "contact",
              header: "Liên hệ",
              detail: true,
              cell: ({ row: { original: r } }) => (
                <>
                  {r.primaryPhone || "—"}
                  <div className="text-text-secondary">
                    {r.city || r.primaryEmail}
                  </div>
                </>
              ),
            },
            {
              id: "updatedAt",
              header: "Trạng thái · Cập nhật",
              accessorKey: "lastUpdated",
              cell: ({ row: { original: r } }) => (
                <>
                  <Status row={r} />
                  <span className="type-caption text-text-secondary">
                    {r.lastUpdated?.slice(0, 10)}
                  </span>
                </>
              ),
            },
            {
              id: "actions",
              header: "Thao tác",
              cell: ({ row }) => <Actions row={row.original} />,
            },
          ]}
          footer={
            <>
              <span className="md:ml-auto">
                {f.page * f.size + 1}–{f.page * f.size + rows.length} / {total}
              </span>
              <select
                aria-label="Số dòng mỗi trang"
                className="min-h-control-sm rounded-md border border-input px-2"
                value={f.size}
                onChange={(e) => set({ ...f, size: +e.target.value, page: 0 })}
              >
                {[20, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n} / trang
                  </option>
                ))}
              </select>
              <Button
                variant="secondary"
                size="sm"
                disabled={!f.page}
                onClick={() => set({ ...f, page: f.page - 1 })}
              >
                Trước
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={(f.page + 1) * f.size >= total}
                onClick={() => set({ ...f, page: f.page + 1 })}
              >
                Sau
              </Button>
            </>
          }
        />
      )}
      {can("create") && (
        <footer className="sticky bottom-0 bg-background py-3 md:hidden">
          <Button
            className="min-h-control-lg w-full"
            onClick={() => nav("/patients/new")}
          >
            <Plus />
            Thêm bệnh nhân
          </Button>
        </footer>
      )}
    </div>
  );
}
