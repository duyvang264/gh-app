import { test, expect, record, button } from "./registry";

for (const width of [390, 768, 1280]) {
  test(
    "registry " +
      width +
      "px: paging, privacy, filters and keyboard navigation",
    async ({ page, registry }) => {
      await page.setViewportSize({ width, height: 800 });
      await registry.open("/patients");
      await expect(page.getByText("1–20 / 24")).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await expect(button(page, "Trước")).toBeDisabled();
      await button(page, "Sau").click();
      await expect(page.getByText("21–24 / 24")).toBeVisible();
      await expect(button(page, "Sau")).toBeDisabled();
      const search = page.getByRole("textbox", { name: "Tìm bệnh nhân" });
      await search.fill("x");
      await expect(page.getByText("Nhập ít nhất 2 ký tự")).toBeVisible();
      await search.fill("zzz");
      await expect(page.getByText("Không có kết quả phù hợp")).toBeVisible();
      await expect(page).toHaveURL(/\/patients$/);
      await search.fill("MRN-00000001");
      await expect(page.getByText("1–1 / 1")).toBeVisible();
      const link = page.getByRole("link", { name: "Mẫu A", exact: true });
      await link.focus();
      await link.press("Enter");
      await expect(page).toHaveURL(record);
      await expect(
        page.getByRole("heading", { name: "Chi tiết bệnh nhân" }),
      ).toBeVisible();
      const trigger = page.getByRole("button", { name: /Thao tác với/ });
      await trigger.press("Enter");
      await expect(
        page.getByRole("menuitem", { name: "Ngừng hoạt động" }),
      ).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(button(page, "Hủy")).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      await page.goBack();
      await expect(search).toHaveValue("MRN-00000001");
      expect(registry.calls.every((r) => r.method() === "GET")).toBeTruthy();
      expect(
        registry.calls.some(
          (r) => new URL(r.url()).searchParams.get("q") === "x",
        ),
      ).toBeFalsy();
    },
  );
}

test("loading, error, retry and truly empty registry", async ({
  page,
  registry,
}) => {
  const gate = Promise.withResolvers<void>();
  await page.route(
    "**/api/v1/patients?*",
    async (route) => {
      await gate.promise;
      await route.fulfill({ status: 503 });
    },
    { times: 1 },
  );
  await registry.open("/patients");
  try {
    await expect(page.getByRole("table")).toHaveAttribute("aria-busy", "true");
  } finally {
    gate.resolve();
  }
  await expect(page.getByRole("alert")).toContainText("Không thể tải dữ liệu");
  await page.route(
    "**/api/v1/patients?*",
    (route) =>
      route.fulfill({
        json: {
          content: [],
          page: { number: 0, size: 20, totalElements: 0, totalPages: 0 },
        },
      }),
    { times: 1 },
  );
  await button(page, "Thử lại").click();
  await expect(page.getByText("Chưa có hồ sơ")).toBeVisible();
  await expect(button(page, "Thêm bệnh nhân")).toBeVisible();
});
