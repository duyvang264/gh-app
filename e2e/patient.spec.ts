import { test, expect, record, button, family } from "./registry";
import type { Page } from "@playwright/test";

async function action(page: Page, name: string) {
  await page.getByRole("button", { name: /Thao tác với/ }).press("Enter");
  await page.getByRole("menuitem", { name, exact: true }).press("Enter");
  const dialog = page.getByRole("dialog", { name });
  await expect(dialog).toBeVisible();
  return dialog;
}

test("create, search by MRN, edit, deactivate, reactivate and delete", async ({
  page,
  registry,
}) => {
  await registry.open("/patients");
  await button(page, "Thêm bệnh nhân").click();
  await family(page).fill("Hồ sơ thử");
  await button(page, "Lưu hồ sơ").click();
  await expect(page.getByRole("heading", { name: "Hồ sơ thử" })).toBeVisible();
  const detail = page.url();
  const mrn = "MRN-00000025";
  await page.getByRole("link", { name: /Danh sách bệnh nhân/ }).click();
  await page.getByRole("textbox", { name: "Tìm bệnh nhân" }).fill(mrn);
  await expect(page.getByText("1–1 / 1")).toBeVisible();
  await expect(page).toHaveURL(/\/patients$/);
  await page.getByRole("link", { name: "Hồ sơ thử" }).click();
  await expect(page).toHaveURL(detail);
  await page.getByRole("link", { name: "Sửa" }).click();
  await page.getByRole("textbox", { name: "Ngày sinh" }).fill("2002-03");
  await button(page, "Lưu hồ sơ").click();
  await expect(
    page.getByRole("definition").filter({ hasText: "2002-03" }),
  ).toBeVisible();
  for (const name of ["Ngừng hoạt động", "Kích hoạt", "Xóa hồ sơ"]) {
    const dialog = await action(page, name);
    await expect(dialog).toContainText(mrn);
    await dialog.getByRole("textbox").fill("Kiểm thử");
    await dialog.getByRole("button", { name, exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole("status").filter({ hasText: name + " thành công" }),
    ).toBeVisible();
    if (name === "Ngừng hoạt động")
      await expect(page.getByText("Hồ sơ đã ngừng hoạt động.")).toBeVisible();
    if (name === "Kích hoạt")
      await expect(page.getByText("Hồ sơ đã ngừng hoạt động.")).toHaveCount(0);
  }
  await expect(page.getByText("Không có kết quả phù hợp")).toBeVisible();
  const writes = registry.calls.filter((r) => r.method() !== "GET");
  expect(writes.map((r) => r.method())).toEqual([
    "POST",
    "PUT",
    "POST",
    "POST",
    "DELETE",
  ]);
  expect(writes.slice(1).map((r) => r.headers()["if-match"])).toEqual([
    'W/"1"',
    'W/"2"',
    'W/"3"',
    'W/"4"',
  ]);
  expect(writes[1].postData()).not.toContain(mrn);
  expect(writes[4].postDataJSON()).toEqual({ reason: "Kiểm thử" });
});

test("two tabs keep the stale draft until explicit reload and require a new save", async ({
  page,
  context,
  registry,
}) => {
  await registry.open(record + "/edit");
  const other = await context.newPage();
  await other.goto(record + "/edit");
  await family(page).fill("Bản nháp");
  await family(other).fill("Bản mới");
  await button(other, "Lưu hồ sơ").click();
  await expect(other.getByRole("heading", { name: "Bản mới" })).toBeVisible();
  await button(page, "Lưu hồ sơ").click();
  const dialog = page.getByRole("dialog", { name: "Phiên bản đã thay đổi" });
  await expect(dialog).toBeVisible();
  await button(page, "Giữ bản nháp").click();
  await expect(family(page)).toHaveValue("Bản nháp");
  await button(page, "Lưu hồ sơ").click();
  await button(page, "Tải bản mới").click();
  await expect(family(page)).toHaveValue("Bản mới");
  expect(registry.calls.filter((r) => r.method() === "PUT")).toHaveLength(3);
  await family(page).fill("Đã đối chiếu");
  await button(page, "Lưu hồ sơ").click();
  await expect(
    page.getByRole("heading", { name: "Đã đối chiếu" }),
  ).toBeVisible();
  expect(
    registry.calls
      .filter((r) => r.method() === "PUT")
      .map((r) => r.headers()["if-match"]),
  ).toEqual(['W/"1"', 'W/"1"', 'W/"1"', 'W/"2"']);
});

test("restricted editor omits protected data and cannot request audit or lifecycle", async ({
  page,
  registry,
}) => {
  await registry.open(record + "/edit", ["search", "read", "update"]);
  await expect(family(page)).toHaveValue("Mẫu A");
  await expect(page.getByText("Người liên hệ")).toHaveCount(0);
  await expect(page.getByText("Hôn nhân")).toHaveCount(0);
  await family(page).fill("Mẫu giới hạn");
  await button(page, "Lưu hồ sơ").click();
  await expect(
    page.getByRole("heading", { name: "Mẫu giới hạn" }),
  ).toBeVisible();
  const body = registry.calls.find((r) => r.method() === "PUT")!.postDataJSON();
  for (const k of ["active", "contacts", "maritalStatus", "tenantId"])
    expect(body).not.toHaveProperty(k);
  expect(JSON.stringify(body)).not.toContain("MRN-");
  await expect(
    page.getByRole("button", { name: /Thao tác với|Nhật ký/ }),
  ).toHaveCount(0);
  expect(registry.calls.some((r) => r.url().endsWith("/audit"))).toBeFalsy();
});

test("blocked deletion discloses no references and does not retry", async ({
  page,
  registry,
}) => {
  await registry.open(record.slice(0, -1) + "3");
  const dialog = await action(page, "Xóa hồ sơ");
  await dialog.getByRole("button", { name: "Xóa hồ sơ", exact: true }).click();
  await expect(
    dialog.getByText("Không thể xóa hồ sơ đang được tham chiếu."),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
  expect(registry.calls.filter((r) => r.method() === "DELETE")).toHaveLength(1);
});
