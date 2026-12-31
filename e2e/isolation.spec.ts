import { test, expect, record, button, family } from "./registry";

test("switch during a pending search drops filters, aborts ALPHA and shows BETA only", async ({
  registry,
  page,
}) => {
  await registry.open("/patients");
  const search = page.getByRole("textbox", { name: "Tìm bệnh nhân" });
  await expect(page.getByText("Mẫu A", { exact: true })).toBeVisible();
  const started = Promise.withResolvers<void>(),
    release = Promise.withResolvers<void>();
  await page.route("**/api/v1/patients?*", async (route) => {
    if (!new URL(route.request().url()).searchParams.has("q"))
      return route.fallback();
    started.resolve();
    await release.promise;
    await route.fallback();
  });
  const aborted = page.waitForEvent("requestfailed", (r) =>
    r.url().includes("q="),
  );
  await search.fill("Mẫu A");
  await started.promise;
  try {
    await registry.switchTo("BETA");
    await expect(search).toHaveValue("");
    await expect(page.getByText("Mẫu B", { exact: true })).toBeVisible();
  } finally {
    release.resolve();
  }
  await aborted;
  await expect(page.getByRole("main")).not.toContainText("Mẫu A");
  await expect(page).toHaveURL(/\/patients$/);
  await registry.switchTo(null);
  await expect(page.getByText("Vui lòng đăng nhập")).toBeVisible();
  await expect(page.getByText("Mẫu B", { exact: true })).toHaveCount(0);
});

test("switch while editing the same UUID discards the old draft and grants", async ({
  registry,
  page,
}) => {
  await registry.open(record + "/edit", ["read", "update"]);
  await family(page).fill("DRAFT ALPHA");
  await expect(page.getByText("Người liên hệ")).toHaveCount(0);
  await registry.switchTo("BETA");
  await expect(family(page)).toHaveValue("Mẫu B");
  await expect(
    page.getByRole("heading", { name: "Người liên hệ" }),
  ).toBeVisible();
  await registry.switchTo("ALPHA");
  await expect(family(page)).toHaveValue("Mẫu A");
  await expect(
    page.getByRole("heading", { name: "Người liên hệ" }),
  ).toHaveCount(0);
  expect(registry.calls.every((r) => r.method() === "GET")).toBeTruthy();
});

test("denied deep link makes no patient request", async ({
  page,
  registry,
}) => {
  await registry.open(record + "/edit", ["read", "search"]);
  await expect(page.getByRole("alert")).toHaveText("Không có quyền truy cập");
  expect(registry.calls).toHaveLength(0);
});

test("create-only receipt never navigates to a protected read", async ({
  page,
  registry,
}) => {
  await registry.open("/patients/new", ["create"]);
  await family(page).fill("Thử nghiệm");
  await button(page, "Lưu hồ sơ").click();
  await expect(page).toHaveURL(/\/done$/);
  await expect(page.getByRole("status")).toContainText("Đã lưu");
  expect(registry.calls.map((r) => r.method())).toEqual(["POST"]);
});
