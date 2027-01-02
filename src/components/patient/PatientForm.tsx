import { message } from "../../messages";
import { useState, useContext, useEffect, useRef } from "react";
import {
  useBlocker,
  useNavigate,
  UNSAFE_DataRouterContext,
} from "react-router-dom";
import { useForm, FormProvider } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { FormField } from "../ui/FormField";
import {
  Address,
  Name,
  Period,
  Field,
  Group,
  Telecom,
  Contact,
} from "./Fields";
import { Card, usePatients, control } from "./shared";
import {
  gender,
  project,
  writable,
  label,
  type Patient,
  type Draft,
} from "../../patient";
import { RestError } from "../../rest";
import { compact, dtoPath, errors } from "../../validation";

function Guard({
  dirty,
  busy,
  accepted,
  identity,
}: {
  dirty: boolean;
  busy: boolean;
  accepted: React.RefObject<boolean>;
  identity: string;
}) {
  const blocker = useBlocker(() => !accepted.current && (dirty || busy));
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty || busy) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, busy]);
  if (blocker.state !== "blocked" || busy) return null;
  return (
    <Modal
      variant="confirm"
      open
      safeFocus
      title="Bỏ thay đổi?"
      identifier={identity}
      destructive
      action="Bỏ thay đổi"
      cancelLabel="Tiếp tục sửa"
      onOpenChange={(v) => {
        if (!v) blocker.reset();
      }}
      onConfirm={blocker.proceed}
    >
      Các thay đổi chưa lưu sẽ bị mất.
    </Modal>
  );
}
function prepare(d: Draft): Draft {
  const result = (compact(d) ?? {}) as Draft;
  return {
    ...result,
    names: result.names ?? [],
    birthDate: result.birthDate ?? null,
    gender: result.gender ?? null,
    deceased: result.deceased ?? null,
    identifiers: result.identifiers ?? [],
    telecoms: result.telecoms ?? [],
    addresses: result.addresses ?? [],
    communications: result.communications ?? [],
    ...("contacts" in d
      ? {
          contacts: result.contacts ?? [],
          maritalStatus: result.maritalStatus ?? null,
        }
      : {}),
  };
}
export function PatientForm({ patient }: { patient?: Patient }) {
  const { api, issuer, can, notice, signal } = usePatients(),
    nav = useNavigate();
  const cache = useQueryClient();
  const router = useContext(UNSAFE_DataRouterContext);
  const [loaded, replace] = useState(patient);
  const accepted = useRef(false);
  const sensitive = can("read-sensitive") && can("update-sensitive");
  const defaults = loaded
    ? writable(loaded, issuer, can)
    : { names: [{ given: [""] }], ...(sensitive ? { contacts: [] } : {}) };
  const form = useForm<Draft>({ defaultValues: defaults });
  const {
    watch,
    setValue,
    reset,
    formState: { isDirty },
  } = form;
  const row = loaded && project(loaded, issuer);
  const identity = row
    ? row.displayName + " · " + (row.primaryIdentifier ?? "")
    : "Hồ sơ mới";
  const death = watch("deceased");
  const [issues, show] = useState<Record<string, string>>({});
  const [conflict, setConflict] = useState(false);
  const summary = useRef<HTMLDivElement>(null);
  function report(messages: Record<string, string>) {
    show(messages);
    for (const [path, message] of Object.entries(messages)) {
      if (path !== "root" && document.getElementsByName(path).length)
        form.setError(path as keyof Draft, { message });
    }
    requestAnimationFrame(() => summary.current?.focus());
  }
  const save = useMutation({
    mutationFn: (draft: Draft) => api.save(prepare(draft), signal, loaded),
    onSuccess: (saved) => {
      if (signal.aborted) return;
      accepted.current = true;
      void cache.invalidateQueries({ queryKey: ["patient"] });
      notice(
        saved.warnings?.some((issue) => issue.code === "GH-PAT-024")
          ? "Đã lưu. Có cảnh báo về định danh, vui lòng kiểm tra hồ sơ."
          : "Đã lưu hồ sơ.",
      );
      nav(saved.id ? "/patients/" + saved.id : "/done", { replace: true });
    },
    onError: (error) => {
      if (signal.aborted) return;
      if (error instanceof RestError) {
        if (error.kind === "conflict") {
          setConflict(true);
          return;
        }
        if (error.status === 404) {
          accepted.current = true;
          notice("Không tìm thấy bệnh nhân");
          nav(can("search") ? "/patients" : "/done", { replace: true });
          return;
        }
        if (error.status === 403 || error.status === 401) {
          report({ root: "Không có quyền lưu hồ sơ." });
          return;
        }
        if (error.errors.length) {
          report(
            Object.fromEntries(
              error.errors.map((e) => [
                e.field ? dtoPath(e.field) : "root",
                message(e.code),
              ]),
            ),
          );
          return;
        }
      }
      report({ root: "Không thể lưu hồ sơ. Kiểm tra kết nối và thử lại." });
    },
  });
  const refresh = useMutation({
    mutationFn: async () => {
      const fresh = loaded && (await api.detail(loaded.id, signal));
      if (!fresh) throw Error();
      return fresh;
    },
    onSuccess: (p) => {
      replace(p);
      reset(writable(p, issuer, can));
      show({});
      setConflict(false);
    },
  });
  const busy = save.isPending || refresh.isPending;
  if (loaded && !issuer)
    return <p role="alert">Chưa cấu hình hệ thống cấp MRN.</p>;
  return (
    <FormProvider {...form}>
      {router && (
        <Guard
          dirty={isDirty}
          busy={busy}
          accepted={accepted}
          identity={identity}
        />
      )}
      <form
        className="mx-auto grid w-full min-w-0 max-w-container-form gap-6"
        noValidate
        onBlur={(e) => {
          const path = e.target.name as keyof Draft;
          if (!path) return;
          const message = errors(form.getValues(), issuer, sensitive)[path];
          if (message) form.setError(path, { message });
          else form.clearErrors(path);
        }}
        onSubmit={(e) => {
          e.preventDefault();
          if (busy) return;
          form.clearErrors();
          const draft = form.getValues(),
            messages = errors(draft, issuer, sensitive);
          if (Object.keys(messages).length) {
            report(messages);
            return;
          }
          show({});
          save.mutate(draft);
        }}
      >
        {row && (
          <div className="rounded-lg border bg-card p-4">
            <strong>{row.displayName}</strong> · {row.primaryIdentifier} ·{" "}
            {row.active ? "Đang hoạt động" : "Ngừng hoạt động"}
          </div>
        )}
        {Object.keys(issues).length > 0 && (
          <div
            role="alert"
            tabIndex={-1}
            ref={summary}
            className="grid gap-2 rounded-lg bg-error-50 p-4 text-error-700"
          >
            {Object.entries(issues).map(([path, msg]) => (
              <button
                key={path}
                type="button"
                className="text-left underline"
                onClick={() => document.getElementsByName(path)[0]?.focus()}
              >
                {msg}
              </button>
            ))}
          </div>
        )}
        <fieldset
          disabled={busy}
          className="grid min-w-0 gap-6"
          key={loaded?.version}
        >
          <Card title="Thông tin cá nhân">
            <div className="grid gap-4">
              <p>Nhập ít nhất một họ hoặc tên.</p>
              <Group
                path="names"
                title="họ tên"
                seed={{ given: [""] }}
                minimum={1}
              >
                {(path) => <Name path={path} />}
              </Group>
              <Field path="gender" title="Giới tính" options={gender} />
              <Field
                path="birthDate"
                title="Ngày sinh"
                hint="YYYY, YYYY-MM hoặc YYYY-MM-DD"
              />
              <fieldset className="flex flex-wrap gap-4">
                <legend className="type-label">Đã mất</legend>
                {["Chưa xác định", "Không", "Có"].map((s, i) => (
                  <label
                    key={s}
                    className="flex min-h-control-sm items-center gap-2"
                  >
                    <input
                      type="radio"
                      name="death"
                      checked={
                        i === (!death ? 0 : death.value === false ? 1 : 2)
                      }
                      onChange={() =>
                        setValue(
                          "deceased",
                          i === 0 ? null : { kind: "boolean", value: i === 2 },
                          { shouldDirty: true },
                        )
                      }
                    />
                    {s}
                  </label>
                ))}
              </fieldset>
              {death && death.value !== false && (
                <FormField
                  label="Ngày mất"
                  helper="Ngày hoặc thời điểm kèm múi giờ, ví dụ 2025-01-01T08:00:00+07:00"
                  error={issues["deceased.value"]}
                >
                  {(c) => (
                    <Input
                      {...c}
                      name="deceased.value"
                      value={death.kind === "dateTime" ? death.value : ""}
                      onChange={(e) =>
                        setValue(
                          "deceased",
                          e.target.value
                            ? { kind: "dateTime", value: e.target.value }
                            : { kind: "boolean", value: true },
                          { shouldDirty: true },
                        )
                      }
                    />
                  )}
                </FormField>
              )}
              {sensitive ? (
                <FormField label="Hôn nhân">
                  {(c) => (
                    <select
                      {...c}
                      className={control}
                      value={watch("maritalStatus")?.coding?.[0]?.code ?? ""}
                      onChange={(e) =>
                        setValue(
                          "maritalStatus",
                          e.target.value
                            ? {
                                coding: [
                                  {
                                    system:
                                      "http://terminology.hl7.org/CodeSystem/v3-MaritalStatus",
                                    code: e.target.value,
                                  },
                                ],
                              }
                            : null,
                          { shouldDirty: true },
                        )
                      }
                    >
                      <option value="">—</option>
                      <option value="S">Độc thân</option>
                      <option value="M">Đã kết hôn</option>
                      <option value="D">Ly hôn</option>
                      <option value="W">Góa</option>
                    </select>
                  )}
                </FormField>
              ) : (
                can("read-sensitive") && <p>{label(loaded?.maritalStatus)}</p>
              )}
            </div>
          </Card>
          <Card title="Định danh bên ngoài">
            <Group path="identifiers" title="định danh">
              {(path) => (
                <>
                  <Field
                    path={path + ".use"}
                    title="Sử dụng"
                    options={["usual", "official", "temp", "secondary", "old"]}
                  />
                  <Field
                    path={path + ".typeCode"}
                    title="Loại định danh"
                    options={[
                      "PI",
                      "MR",
                      ...(sensitive ? ["NI", "PPN", "DL", "SS"] : []),
                    ]}
                  />
                  <Field
                    path={path + ".system"}
                    title="Hệ thống (URI)"
                    required
                  />
                  <Field path={path + ".value"} title="Giá trị" required />
                  <Period path={path} />
                </>
              )}
            </Group>
          </Card>
          <Card title="Liên hệ">
            <Group path="telecoms" title="kênh liên hệ">
              {(path) => <Telecom path={path} />}
            </Group>
          </Card>
          <Card title="Địa chỉ">
            <Group path="addresses" title="địa chỉ">
              {(path) => <Address path={path} />}
            </Group>
          </Card>
          <Card title="Ngôn ngữ">
            <Group
              path="communications"
              title="ngôn ngữ"
              seed={{ language: { coding: [{ system: "urn:ietf:bcp:47" }] } }}
            >
              {(path) => (
                <>
                  <Field
                    path={path + ".language.coding.0.code"}
                    title="Ngôn ngữ (BCP-47)"
                    kind="language"
                    required
                  />
                  <Field
                    path={path + ".preferred"}
                    title="Ưu tiên"
                    kind="check"
                  />
                </>
              )}
            </Group>
          </Card>
          {sensitive ? (
            <Card title="Người liên hệ">
              <Group path="contacts" title="người liên hệ">
                {(path) => <Contact path={path} />}
              </Group>
            </Card>
          ) : (
            can("read-sensitive") &&
            loaded?.contacts?.map((c, i) => (
              <p key={i}>{c.name?.family} · Chỉ đọc</p>
            ))
          )}
        </fieldset>
        <footer className="sticky bottom-0 flex flex-col-reverse justify-end gap-3 border-t bg-card p-4 md:flex-row">
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() =>
              nav(
                row
                  ? "/patients/" + row.id
                  : can("search")
                    ? "/patients"
                    : "/done",
              )
            }
          >
            Hủy
          </Button>
          <Button
            type="submit"
            loading={busy}
            className="max-md:min-h-control-lg"
          >
            Lưu hồ sơ
          </Button>
        </footer>
      </form>
      {conflict && (
        <Modal
          open
          safeFocus
          variant="confirm"
          title="Phiên bản đã thay đổi"
          identifier={identity}
          cancelLabel="Giữ bản nháp"
          action="Tải bản mới"
          locked={busy}
          submitting={busy}
          onConfirm={() => refresh.mutate()}
          onOpenChange={(v) => setConflict(v)}
          error={refresh.isError ? "Không tải được hồ sơ" : undefined}
        >
          Tải bản mới sẽ thay thế bản nháp và mất các thay đổi chưa lưu.
        </Modal>
      )}
    </FormProvider>
  );
}
