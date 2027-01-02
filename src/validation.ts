import { z } from "zod";
import { today, sensitive, type Draft } from "./patient";
export function validDate(value: string) {
  return (
    /^\d{4}(-\d\d(-\d\d)?)?$/.test(value) &&
    !value.startsWith("0000") &&
    z.iso
      .date()
      .safeParse(value + ({ 4: "-01-01", 7: "-01" }[value.length] ?? ""))
      .success
  );
}
function validContactUrl(value: string) {
  try {
    const url = new URL(value);
    return (
      /^[a-z][a-z0-9+.-]*:\/\//i.test(value) &&
      !!url.hostname &&
      !/\s/.test(value)
    );
  } catch {
    return false;
  }
}
export function compact(value: unknown): unknown {
  if (typeof value === "string") return value.trim() || undefined;
  if (Array.isArray(value)) return value.map(compact).filter((v) => v != null);
  if (value && typeof value === "object") {
    const entries = Object.entries(value)
      .map(([k, v]) => [k, compact(v)])
      .filter(([, v]) => v != null && (!Array.isArray(v) || v.length));
    return entries.length ? Object.fromEntries(entries) : undefined;
  }
  return value ?? undefined;
}
export function errors(d: Draft, issuer: string, allowSensitive: boolean) {
  const result: Record<string, string> = {};
  const fail = (field: string, msg: string) => {
    result[field] = msg;
  };
  const names = d.names ?? [];
  if (!names.some((n) => n.family?.trim() || n.given?.some((v) => v.trim())))
    fail("names.0.family", "Nhập họ hoặc tên bệnh nhân");
  names.forEach((n, i) => {
    if (!n.family?.trim() && !n.given?.some((v) => v.trim()) && !n.text)
      fail("names." + i + ".family", "Nhập họ hoặc tên");
  });
  if (d.birthDate && (!validDate(d.birthDate) || d.birthDate > today()))
    fail("birthDate", "Nhập ngày sinh hợp lệ, không ở tương lai");
  if (d.deceased?.kind === "dateTime") {
    const v = d.deceased.value;
    if (
      (v.includes("T") ? Date.parse(v) > Date.now() : v > today()) ||
      !(
        validDate(v) || z.iso.datetime({ offset: true }).safeParse(v).success
      ) ||
      (d.birthDate &&
        v.slice(0, 10) < d.birthDate.slice(0, Math.min(10, v.length)))
    )
      fail("deceased.value", "Kiểm tra ngày mất và múi giờ");
  }
  d.identifiers?.forEach((i, n) => {
    const path = "identifiers." + n;
    if (
      !i.system ||
      !z.url().safeParse(i.system).success ||
      i.system === issuer
    )
      fail(path + ".system", "Nhập URI ngoài hệ thống cấp MRN");
    if (!i.value?.trim()) fail(path + ".value", "Nhập giá trị định danh");
    if (!allowSensitive && sensitive(i))
      fail(path + ".typeCode", "Không có quyền sửa định danh này");
  });
  function points(items: Draft["telecoms"], prefix: string) {
    items?.forEach((t, i) => {
      const k = prefix + "." + i;
      if (t.value && !t.system) fail(k + ".system", "Chọn kênh liên hệ");
      if (
        t.value &&
        ((t.system === "email" && !z.email().safeParse(t.value).success) ||
          (t.system === "url" && !validContactUrl(t.value)) ||
          (["sms", "phone", "fax"].includes(t.system ?? "") &&
            !/\d/.test(t.value)))
      )
        fail(k + ".value", "Kiểm tra thông tin liên hệ");
      if (t.rank != null && (!Number.isInteger(t.rank) || t.rank < 1))
        fail(k + ".rank", "Nhập số nguyên dương");
    });
  }
  points(d.telecoms, "telecoms");
  d.contacts?.forEach((c, i) => {
    points(c.telecoms, "contacts." + i + ".telecoms");
    if (
      !compact(c.name) &&
      !compact(c.address) &&
      !c.telecoms?.some((t) => t.value?.trim())
    )
      fail("contacts." + i + ".name.family", "Nhập tên, liên hệ hoặc địa chỉ");
  });
  d.communications?.forEach((c, i) => {
    const v = c.language?.coding?.[0]?.code;
    try {
      if (!v || !Intl.getCanonicalLocales(v).length) throw Error();
    } catch {
      fail(
        "communications." + i + ".language.coding.0.code",
        "Nhập mã ngôn ngữ BCP-47",
      );
    }
  });
  function check(v: unknown, path: string) {
    if (
      typeof v === "string" &&
      v.length > (path.endsWith(".text") ? 1000 : 255)
    )
      fail(path, "Nội dung quá dài");
    if (v && typeof v === "object") {
      if (path.endsWith(".period")) {
        const { start, end } = v as { start?: string; end?: string };
        if (start && end && start > end)
          fail(path + ".end", "Ngày kết thúc trước ngày bắt đầu");
        for (const [k, date] of Object.entries({ start, end }))
          if (
            date &&
            !validDate(date) &&
            !z.iso.datetime({ offset: true }).safeParse(date).success
          )
            fail(path + "." + k, "Ngày không hợp lệ");
      }
      for (const [k, child] of Object.entries(v))
        check(child, path ? path + "." + k : k);
    }
  }
  check(d, "");
  return result;
}
export function dtoPath(path: string) {
  const groups: Record<string, string> = {
    contact: "contacts",
    communication: "communications",
    identifier: "identifiers",
    name: "names",
    address: "addresses",
    telecom: "telecoms",
    deceasedBoolean: "deceased",
    deceasedDateTime: "deceased",
  };
  const parts = path
    .replace(/^Patient\./, "")
    .replace(/\[(\d+)\]/g, ".$1")
    .split(".");
  return parts
    .map((k, i) => (i === 0 || k === "telecom" ? (groups[k] ?? k) : k))
    .join(".");
}
