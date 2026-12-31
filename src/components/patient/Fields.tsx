import { useState, type ReactNode } from "react";
import { useController, useFieldArray, useFormContext } from "react-hook-form";
import { ArrowUp, ArrowDown, Trash2, Plus } from "lucide-react";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { FormField } from "../ui/FormField";
import { gender } from "../../patient";
import { control } from "./shared";
type FieldProps = {
  path: string;
  title: string;
  options?: string[] | Record<string, string>;
  hint?: string;
  kind?: "number" | "area" | "language" | "check" | "email" | "tel";
  required?: boolean;
};
export function Field({
  path,
  title,
  options,
  hint,
  kind,
  required,
}: FieldProps) {
  const { field, fieldState } = useController({ name: path });
  const values = Array.isArray(options)
    ? Object.fromEntries(options.map((v) => [v, v]))
    : options;
  return (
    <FormField
      label={title}
      helper={hint}
      required={required}
      error={fieldState.error?.message}
    >
      {(c) => {
        const props = { ...c, ...field, value: field.value ?? "" };
        if (values)
          return (
            <select {...props} className={control}>
              <option value="">—</option>
              {field.value && !values[field.value] && (
                <option>{field.value}</option>
              )}
              {Object.entries(values).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          );
        if (kind === "area") return <textarea {...props} className={control} />;
        if (kind === "check")
          return (
            <input
              {...props}
              type="checkbox"
              checked={!!field.value}
              onChange={(e) => field.onChange(e.target.checked)}
              className="size-control-sm"
            />
          );
        if (kind === "language")
          return (
            <>
              <Input {...props} list={c.id + "-languages"} />
              <datalist id={c.id + "-languages"}>
                <option value="vi" />
                <option value="en" />
                <option value="fr" />
                <option value="zh" />
              </datalist>
            </>
          );
        return (
          <Input
            {...props}
            type={kind}
            onChange={(e) =>
              field.onChange(
                kind === "number"
                  ? e.target.value
                    ? Number(e.target.value)
                    : null
                  : e.target.value,
              )
            }
          />
        );
      }}
    </FormField>
  );
}
export function Group({
  path,
  title,
  children,
  seed = {},
  minimum = 0,
}: {
  path: string;
  title: string;
  children: (p: string) => ReactNode;
  seed?: object;
  minimum?: number;
}) {
  const { fields, append, remove, move } = useFieldArray({
    name: path,
    keyName: "key",
  });
  const [message, say] = useState("");
  function focus(i: number) {
    requestAnimationFrame(() =>
      document
        .getElementById(path + "." + i)
        ?.querySelector<HTMLElement>("input,select,textarea")
        ?.focus(),
    );
  }
  return (
    <div className="col-span-full grid min-w-0 gap-3">
      {fields.map((field, i) => (
        <fieldset
          className="grid min-w-0 gap-4 rounded-lg border p-4 lg:grid-cols-2"
          key={field.key}
          id={path + "." + i}
        >
          <legend className="type-strong px-2">
            {title} {i + 1}
          </legend>
          {children(path + "." + i)}
          <div className="col-span-full flex gap-2">
            {[-1, 1].map((dir) => (
              <Button
                key={dir}
                variant="secondary"
                size="sm"
                disabled={!fields[i + dir]}
                iconLabel={
                  (dir === 1 ? "Xuống " : "Lên ") + title + " " + (i + 1)
                }
                onClick={() => {
                  move(i, i + dir);
                  say(title + " · vị trí " + (i + dir + 1));
                  focus(i + dir);
                }}
              >
                {dir === 1 ? <ArrowDown /> : <ArrowUp />}
              </Button>
            ))}
            {fields.length > minimum && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  remove(i);
                  say("Đã xóa " + title);
                  focus(Math.max(0, Math.min(i, fields.length - 2)));
                }}
              >
                <Trash2 />
                Xóa {title}
              </Button>
            )}
          </div>
        </fieldset>
      ))}
      <Button
        variant="secondary"
        size="sm"
        className="justify-self-start"
        onClick={() => {
          append(seed);
          say(title + " " + (fields.length + 1));
          focus(fields.length);
        }}
      >
        <Plus />
        Thêm {title}
      </Button>
      <span role="status" className="sr-only">
        {message}
      </span>
    </div>
  );
}
function Ordered({ path, title }: { path: string; title: string }) {
  const { field, fieldState } = useController({ name: path });
  const values: string[] = field.value ?? [];
  const [ids, setIds] = useState<string[]>(() =>
    values.map(() => crypto.randomUUID()),
  );
  function update(next: string[], keys: string[]) {
    field.onChange(next);
    setIds(keys);
  }
  const { getFieldState } = useFormContext();
  return (
    <div className="grid gap-2">
      {values.map((v, i) => (
        <FormField
          key={ids[i]}
          label={title + " " + (i + 1)}
          error={
            getFieldState(path + "." + i).error?.message ??
            fieldState.error?.message
          }
        >
          {(c) => (
            <div className="flex items-center gap-2">
              <Input
                {...c}
                name={path + "." + i}
                value={v}
                onBlur={field.onBlur}
                onChange={(e) =>
                  field.onChange(
                    values.map((s, n) => (i === n ? e.target.value : s)),
                  )
                }
              />
              <Button
                size="sm"
                disabled={!i}
                variant="secondary"
                iconLabel={"Đưa lên " + title + " " + (i + 1)}
                onClick={() => {
                  const next = [...values],
                    keys = [...ids];
                  next.splice(i - 1, 0, ...next.splice(i, 1));
                  keys.splice(i - 1, 0, ...keys.splice(i, 1));
                  update(next, keys);
                }}
              >
                <ArrowUp />
              </Button>
              <Button
                size="sm"
                iconLabel={"Xóa " + title + " " + (i + 1)}
                onClick={() =>
                  update(
                    values.filter((_, n) => n !== i),
                    ids.filter((_, n) => n !== i),
                  )
                }
              >
                <Trash2 />
              </Button>
            </div>
          )}
        </FormField>
      ))}
      <Button
        variant="secondary"
        size="sm"
        onClick={() => update([...values, ""], [...ids, crypto.randomUUID()])}
      >
        + {title}
      </Button>
    </div>
  );
}
export function Period({ path }: { path: string }) {
  return (
    <>
      <Field path={path + ".period.start"} title="Từ ngày" hint="YYYY-MM-DD" />
      <Field path={path + ".period.end"} title="Đến ngày" hint="YYYY-MM-DD" />
    </>
  );
}
export function Name({ path }: { path: string }) {
  return (
    <>
      <Field path={path + ".family"} title="Họ" />
      <Ordered path={path + ".given"} title="Tên" />
      <Field
        path={path + ".use"}
        title="Loại tên"
        options={[
          "usual",
          "official",
          "temp",
          "nickname",
          "anonymous",
          "old",
          "maiden",
        ]}
      />
      <Ordered path={path + ".prefix"} title="Tiền tố" />
      <Ordered path={path + ".suffix"} title="Hậu tố" />
      <Period path={path} />
    </>
  );
}
export function Telecom({ path }: { path: string }) {
  const { watch } = useFormContext();
  const system = watch(path + ".system");
  return (
    <>
      <Field
        path={path + ".system"}
        title="Kênh"
        options={["phone", "fax", "email", "pager", "url", "sms", "other"]}
      />
      <Field
        path={path + ".value"}
        title="Liên hệ"
        kind={
          system === "email" ? "email" : system === "phone" ? "tel" : undefined
        }
      />
      <Field path={path + ".rank"} title="Thứ tự ưu tiên" kind="number" />
      <Field
        path={path + ".use"}
        title="Sử dụng"
        options={["home", "work", "temp", "old", "mobile"]}
      />
      <Period path={path} />
    </>
  );
}
export function Address({ path }: { path: string }) {
  return (
    <>
      <Field
        path={path + ".use"}
        title="Sử dụng"
        options={["home", "work", "temp", "old", "billing"]}
      />
      <Field
        path={path + ".type"}
        title="Loại"
        options={["postal", "physical", "both"]}
      />
      <Ordered path={path + ".line"} title="Dòng địa chỉ" />
      {Object.entries({
        city: "Thành phố",
        district: "Quận / huyện",
        state: "Tỉnh",
        postalCode: "Mã bưu chính",
        country: "Quốc gia",
      }).map(([k, title]) => (
        <Field key={k} path={path + "." + k} title={title} />
      ))}
      <Field path={path + ".text"} title="Địa chỉ đầy đủ" kind="area" />
      <Period path={path} />
    </>
  );
}
export function Contact({ path }: { path: string }) {
  return (
    <>
      <Field path={path + ".gender"} title="Giới tính" options={gender} />
      <Group
        path={path + ".relationship"}
        title="quan hệ"
        seed={{
          coding: [{ system: "http://terminology.hl7.org/CodeSystem/v2-0131" }],
        }}
      >
        {(k) => (
          <Field
            path={k + ".coding.0.code"}
            title="Quan hệ"
            options={["C", "E", "F", "I", "N", "S", "U"]}
          />
        )}
      </Group>
      <Name path={path + ".name"} />
      <Group title="kênh liên hệ" path={path + ".telecoms"}>
        {(k) => <Telecom path={k} />}
      </Group>
      <Address path={path + ".address"} />
      <Period path={path} />
    </>
  );
}
