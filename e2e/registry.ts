import {
  test as base,
  expect,
  type Page,
  type Request,
} from "@playwright/test";
import { fixture, id } from "../src/fixture";
import type { Identity } from "./Session";

export { expect };
export const record = "/patients/" + id;
export const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
export const family = (page: Page) =>
  page
    .getByRole("group", { name: "họ tên 1", exact: true })
    .getByRole("textbox", { name: "Họ", exact: true });

function store(tenant: "ALPHA" | "BETA", grants?: string[]) {
  const { session, issuer, transport } = fixture(tenant, grants);
  const identity: Identity = {
    session: { ...session, accessToken: "fixture-only-" + tenant },
    issuer,
  };
  return { identity, transport };
}

export const test = base.extend<{
  registry: {
    open: (path: string, grants?: string[]) => Promise<void>;
    switchTo: (tenant: "ALPHA" | "BETA" | null) => Promise<void>;
    calls: Request[];
  };
}>({
  registry: async ({ context, page, baseURL }, use) => {
    const stores = { ALPHA: store("ALPHA"), BETA: store("BETA") };
    const calls: Request[] = [];
    await context.route("**/*", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (url.origin !== baseURL) return route.abort();
      if (!/^\/(api|fhir)\//.test(url.pathname)) return route.continue();
      calls.push(req);
      const current = Object.values(stores).find(
        (s) =>
          req.headers().authorization ===
          "Bearer " + s.identity.session?.accessToken,
      );
      if (!current) return route.fulfill({ status: 401 });
      const res = await current.transport(req.url(), {
        method: req.method(),
        headers: req.headers(),
        body: req.postData(),
      });
      await route.fulfill({
        status: res.status,
        headers: Object.fromEntries(res.headers),
        body: await res.text(),
      });
    });
    await use({
      calls,
      async open(path, grants) {
        if (grants) stores.ALPHA = store("ALPHA", grants);
        await context.addInitScript((identity) => {
          window.fixtureIdentity = identity;
        }, stores.ALPHA.identity);
        await page.goto(path);
      },
      async switchTo(key) {
        await page.evaluate(
          (identity) => window.switchFixture!(identity),
          key ? stores[key].identity : { session: null, issuer: "" },
        );
      },
    });
  },
});
