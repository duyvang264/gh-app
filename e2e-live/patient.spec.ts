import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { withRevokedEditor } from "./membership";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const family = (page: Page) =>
  page
    .getByRole("group", { name: "họ tên 1", exact: true })
    .getByRole("textbox", { name: "Họ", exact: true });
const heading = (page: Page, name: string) =>
  page.getByRole("heading", { name, exact: true });
const list = (page: Page) =>
  page.getByRole("link", { name: /Danh sách bệnh nhân/ }).click();
const search = (page: Page, name: string) =>
  page.getByRole("textbox", { name: "Tìm bệnh nhân" }).fill(name);
const patient = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true });
const unique = () => "Mẫu" + Date.now();

type Account = "alpha-admin" | "beta-admin" | "alpha-editor" | "alpha-auditor";
const dir = resolve(
  process.env.GH_KEYCLOAK_TEST_DIR ?? "../gh-fhir-core/target/kcdev",
);
const origin = "http://127.0.0.1:5173";
const issuer = "https://127.0.0.1:8443/realms/goldhealth";

async function login(page: Page, account: Account, route = "/") {
  await page.goto(route);
  await button(page, "Đăng nhập").click();
  await page.waitForURL(issuer + "/**");
  const request = new URL(page.url());
  if (
    request.searchParams.get("client_id") !== "gh-app" ||
    request.searchParams.get("code_challenge_method") !== "S256" ||
    !request.searchParams.has("state") ||
    !request.searchParams.has("nonce")
  )
    throw Error("OIDC request failed");
  await page.locator("#username").fill(account);
  const password = readFileSync(
    resolve(dir, account + ".secret"),
    "utf8",
  ).trim();
  try {
    await page.locator("#password").fill(password);
    await page.locator("#kc-login").click();
    await page.waitForURL(
      (url) =>
        url.origin === origin &&
        !url.search &&
        url.pathname.startsWith("/patients"),
    );
  } catch {
    throw Error("Keycloak sign-in failed");
  }
  await expect(button(page, "Đăng xuất")).toBeVisible();
  await expect(page).toHaveURL(origin + (route === "/" ? "/patients" : route));
}

async function logout(page: Page) {
  await button(page, "Đăng xuất").click();
  await page.waitForURL(
    (url) =>
      url.origin === issuer.split("/realms")[0] ||
      (url.origin === origin && url.pathname === "/"),
  );
  if (page.url().startsWith(issuer)) {
    await page.locator("#kc-logout").click();
  }
  await expect(button(page, "Đăng nhập")).toBeVisible();
}

test("PKCE login, reload, logout and protected route", async ({ page }) => {
  await login(page, "alpha-admin");
  await expect(page.getByRole("heading", { name: "Bệnh nhân" })).toBeVisible();
  await page.reload();
  await expect(button(page, "Đăng xuất")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Bệnh nhân" })).toBeVisible();
  await logout(page);
  await page.goto("/patients");
  await expect(button(page, "Đăng nhập")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Bệnh nhân" })).toHaveCount(0);
});

async function create(page: Page, name: string) {
  await button(page, "Thêm bệnh nhân").click();
  await family(page).fill(name);
  await button(page, "Lưu hồ sơ").click();
  await expect(heading(page, name)).toBeVisible();
  return new URL(page.url()).pathname;
}

async function action(page: Page, name: string) {
  await page.getByRole("button", { name: /Thao tác với/ }).press("Enter");
  await page.getByRole("menuitem", { name, exact: true }).press("Enter");
  const dialog = page.getByRole("dialog", { name });
  await dialog.getByRole("textbox").fill("Kiểm thử FE-04");
  await dialog.getByRole("button", { name, exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("status").filter({ hasText: name + " thành công" }),
  ).toBeVisible();
}

test("create, search, detail, update and lifecycle with If-Match", async ({
  page,
}) => {
  await login(page, "alpha-admin");
  const name = unique();
  const versions: string[] = [];
  page.on("request", (request) => {
    if (
      request.url().startsWith(origin + "/api/v1/patients/") &&
      request.method() !== "GET"
    )
      versions.push(request.headers()["if-match"]);
  });
  const path = await create(page, name);
  await list(page);
  await search(page, name);
  await patient(page, name).click();
  await expect(page).toHaveURL(origin + path);
  await button(page, "Xem FHIR").click();
  await expect(page.locator("pre")).toContainText(name);
  await button(page, "Nhật ký").click();
  await expect(page.getByRole("listitem").first()).toBeVisible();
  await page.getByRole("link", { name: "Sửa" }).click();
  await page.getByRole("textbox", { name: "Ngày sinh" }).fill("2002-03");
  await button(page, "Lưu hồ sơ").click();
  await expect(
    page.getByRole("definition").filter({ hasText: "2002-03" }),
  ).toBeVisible();
  await action(page, "Ngừng hoạt động");
  await expect(page.getByText("Hồ sơ đã ngừng hoạt động.")).toBeVisible();
  await action(page, "Kích hoạt");
  await expect(page.getByText("Hồ sơ đã ngừng hoạt động.")).toHaveCount(0);
  await action(page, "Xóa hồ sơ");
  await expect(page.getByText("Không có kết quả phù hợp")).toBeVisible();
  expect(versions).toEqual(['W/"1"', 'W/"2"', 'W/"3"', 'W/"4"']);
});

test("two authenticated tabs resolve GH-PAT-004 without overwriting", async ({
  page,
  context,
}) => {
  await login(page, "alpha-admin");
  const name = unique();
  const path = await create(page, name);
  await page.getByRole("link", { name: "Sửa" }).click();
  await family(page).fill(name + " nháp");
  const other = await context.newPage();
  await other.goto(path + "/edit");
  await expect(button(other, "Đăng xuất")).toBeVisible();
  await expect(heading(other, "Sửa bệnh nhân")).toBeVisible();
  await family(other).fill(name + " mới");
  await button(other, "Lưu hồ sơ").click();
  await expect(heading(other, name + " mới")).toBeVisible();
  const conflict = page.waitForResponse(
    (r) => r.request().method() === "PUT" && r.status() === 409,
  );
  await button(page, "Lưu hồ sơ").click();
  const problem = await (await conflict).json();
  expect(
    problem.errors.some(
      (issue: { code: string }) => issue.code === "GH-PAT-004",
    ),
  ).toBe(true);
  await button(page, "Giữ bản nháp").click();
  await expect(family(page)).toHaveValue(name + " nháp");
  await button(page, "Lưu hồ sơ").click();
  await button(page, "Tải bản mới").click();
  await expect(family(page)).toHaveValue(name + " mới");
  await family(page).fill(name + " đã đối chiếu");
  await button(page, "Lưu hồ sơ").click();
  await expect(heading(page, name + " đã đối chiếu")).toBeVisible();
  await action(page, "Xóa hồ sơ");
});

test("invalid form blocks writes and preserves the draft", async ({ page }) => {
  await login(page, "alpha-admin", "/patients/new");
  let writes = 0;
  page.on("request", (r) => {
    if (r.url() === origin + "/api/v1/patients" && r.method() === "POST")
      writes++;
  });
  await button(page, "Lưu hồ sơ").click();
  await expect(page.getByRole("alert").first()).toContainText(
    "Nhập họ hoặc tên",
  );
  const name = unique();
  await family(page).fill(name);
  await page.getByRole("textbox", { name: "Ngày sinh" }).fill("2099-02-01");
  await button(page, "Lưu hồ sơ").click();
  await expect(page.getByText(/không ở tương lai/).first()).toBeVisible();
  await expect(family(page)).toHaveValue(name);
  expect(writes).toBe(0);
});

test("REST validation returns a field error and does not create a patient", async ({
  page,
}) => {
  await login(page, "alpha-admin", "/patients/new");
  const name = unique();
  await family(page).fill(name);
  await button(page, "Thêm kênh liên hệ").click();
  await page
    .getByRole("combobox", { name: "Kênh", exact: true })
    .selectOption("url");
  await page
    .getByRole("textbox", { name: "Liên hệ", exact: true })
    .fill("mailto:synthetic@example.invalid");
  await button(page, "Lưu hồ sơ").click();
  await expect(
    page.getByText("Kiểm tra thông tin liên hệ").first(),
  ).toBeVisible();
  await expect(family(page)).toHaveValue(name);
  await page
    .getByRole("textbox", { name: "Liên hệ", exact: true })
    .fill("https://example.invalid");
  // Deliberately exercise the server validation independently of the client.
  await page.route("**/api/v1/patients", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    const body = route.request().postDataJSON();
    body.telecoms[0].value = "mailto:synthetic@example.invalid";
    await route.continue({ postData: JSON.stringify(body) });
  });
  const result = page.waitForResponse(
    (r) =>
      r.url() === origin + "/api/v1/patients" &&
      r.request().method() === "POST",
  );
  await button(page, "Lưu hồ sơ").click();
  expect((await result).status()).toBe(400);
  await expect(page.getByRole("alert").first()).toContainText(
    "Địa chỉ URL chưa hợp lệ",
  );
  await expect(family(page)).toHaveValue(name);
});

test("restricted editor can edit but cannot read or erase protected fields", async ({
  page,
}) => {
  await login(page, "alpha-admin", "/patients/new");
  const name = unique();
  await family(page).fill(name);
  await page.getByRole("combobox", { name: "Hôn nhân" }).selectOption("M");
  await button(page, "Lưu hồ sơ").click();
  await expect(heading(page, name)).toBeVisible();
  const path = new URL(page.url()).pathname;
  await logout(page);
  await login(page, "alpha-editor");
  await expect(button(page, "Thêm bệnh nhân")).toHaveCount(0);
  await expect(
    page.getByRole("textbox", { name: "Tìm bệnh nhân" }),
  ).toHaveCount(0);
  await page.getByRole("textbox", { name: "Họ", exact: true }).fill(name);
  await patient(page, name).click();
  await expect(page.getByText("Hôn nhân")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /Thao tác với|Nhật ký/ }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "Sửa" }).click();
  await expect(family(page)).toHaveValue(name);
  await expect(page.getByText("Hôn nhân")).toHaveCount(0);
  await family(page).fill(name + " sửa");
  await button(page, "Lưu hồ sơ").click();
  await expect(heading(page, name + " sửa")).toBeVisible();
  await logout(page);
  await login(page, "alpha-admin", path);
  await expect(heading(page, name + " sửa")).toBeVisible();
  await expect(
    page.getByRole("definition").filter({ hasText: /Đã kết hôn|^M$/ }),
  ).toBeVisible();
  await action(page, "Xóa hồ sơ");
});

test("audit-only user is denied Patient screens", async ({ page }) => {
  await login(page, "alpha-auditor");
  await expect(page.getByRole("alert")).toHaveText("Không có quyền truy cập");
  await expect(button(page, "Thêm bệnh nhân")).toHaveCount(0);
  await expect(heading(page, "Bệnh nhân")).toHaveCount(0);
});

test("ALPHA and BETA isolate search, detail and cached data across logout", async ({
  page,
  context,
}) => {
  await login(page, "alpha-admin");
  const alpha = unique();
  const a = await create(page, alpha);
  const other = await context.newPage();
  await other.goto(a);
  await expect(heading(other, alpha)).toBeVisible();
  await logout(page);
  await expect(button(other, "Đăng nhập")).toBeVisible();
  await expect(heading(other, alpha)).toHaveCount(0);
  await login(page, "beta-admin");
  await expect(page.getByText(alpha)).toHaveCount(0);
  const beta = unique();
  const b = await create(page, beta);
  await list(page);
  await search(page, alpha);
  await expect(page.getByText("Không có kết quả phù hợp")).toBeVisible();
  await page.goto(a);
  await expect(page.getByRole("alert")).toHaveText("Không tìm thấy bệnh nhân");
  await page.goto(b);
  await expect(heading(page, beta)).toBeVisible();
  await action(page, "Xóa hồ sơ");
  await logout(page);
  await login(page, "alpha-admin");
  await search(page, beta);
  await expect(page.getByText("Không có kết quả phù hợp")).toBeVisible();
  await page.goto(b);
  await expect(page.getByRole("alert")).toHaveText("Không tìm thấy bệnh nhân");
  await page.goto(a);
  await expect(heading(page, alpha)).toBeVisible();
  await action(page, "Xóa hồ sơ");
});

test("server search, status filter, sorting and pagination", async ({
  page,
}) => {
  test.setTimeout(120000);
  await login(page, "beta-admin");
  const prefix = unique();
  const names = Array.from(
    { length: 21 },
    (_, i) => prefix + String(i).padStart(2, "0"),
  );
  const paths: string[] = [];
  for (const name of names) {
    paths.push(await create(page, name));
    await list(page);
  }
  await search(page, prefix);
  await expect(page.getByText("21 kết quả", { exact: true })).toBeVisible();
  await page
    .getByRole("combobox", { name: "Trạng thái hồ sơ" })
    .selectOption("false");
  await expect(page.getByText("Không có kết quả phù hợp")).toBeVisible();
  await page
    .getByRole("combobox", { name: "Trạng thái hồ sơ" })
    .selectOption("true");
  await expect(patient(page, names[0])).toBeVisible();
  await expect(patient(page, names[20])).toHaveCount(0);
  await button(page, "Sau").click();
  await expect(patient(page, names[20])).toBeVisible();
  await expect(patient(page, names[0])).toHaveCount(0);
  await button(page, "Trước").click();
  await expect(patient(page, names[0])).toBeVisible();
  await button(page, "Bệnh nhân").click();
  await expect(patient(page, names[20])).toBeVisible();
  await expect(patient(page, names[0])).toHaveCount(0);
  for (let i = names.length - 1; i >= 0; i--) {
    await patient(page, names[i]).click();
    await expect(page).toHaveURL(origin + paths[i]);
    await expect(heading(page, names[i])).toBeVisible();
    await action(page, "Xóa hồ sơ");
  }
  await expect(page.getByText("Không có kết quả phù hợp")).toBeVisible();
});

test("real Keycloak refresh keeps a valid session and tokens out of storage", async ({
  page,
}) => {
  await page.clock.install();
  await login(page, "alpha-admin");
  await expect(heading(page, "Bệnh nhân")).toBeVisible();
  const refresh = page.waitForResponse(
    (r) =>
      r.url() === issuer + "/protocol/openid-connect/token" &&
      r.status() === 200,
  );
  await page.clock.fastForward(260000);
  await refresh;
  await page.clock.setFixedTime(new Date());
  await expect(button(page, "Đăng xuất")).toBeVisible();
  await expect(heading(page, "Bệnh nhân")).toBeVisible();
  const stored = await page.evaluate(() =>
    [localStorage, sessionStorage].some((store) =>
      Object.values(store).some((v) =>
        /access_token|refresh_token|id_token/.test(v),
      ),
    ),
  );
  expect(stored).toBe(false);
  await logout(page);
});

test("expired session clears the workspace and requires sign-in", async ({
  page,
}) => {
  await page.clock.install();
  await login(page, "alpha-admin");
  await expect(heading(page, "Bệnh nhân")).toBeVisible();
  await page.clock.fastForward(310000);
  await expect(page.getByRole("alert")).toHaveText(
    "Phiên đăng nhập đã hết hạn.",
  );
  await expect(heading(page, "Bệnh nhân")).toHaveCount(0);
  await expect(button(page, "Đăng nhập")).toBeVisible();
});

test("revoked editor membership clears results on backend denial", async ({
  page,
}) => {
  test.skip(
    !process.env.GH_FE04_PG_WORK,
    "Requires the disposable pg17.sh --serve cluster",
  );
  await login(page, "alpha-editor");
  await expect(heading(page, "Bệnh nhân")).toBeVisible();
  await expect(page.getByRole("table")).toBeVisible();
  await withRevokedEditor(dir, async () => {
    const denied = page.waitForResponse(
      (r) =>
        r.url().startsWith(origin + "/api/v1/patients") && r.status() === 403,
    );
    await page.getByRole("textbox", { name: "Họ", exact: true }).fill(unique());
    await denied;
    await expect(page.getByRole("alert")).toHaveText("Không có quyền truy cập");
    await expect(page.getByRole("table")).toHaveCount(0);
    await expect(button(page, "Đăng nhập")).toBeVisible();
  });
  await page.goto("/patients");
  await expect(page.getByRole("table")).toBeVisible();
});
