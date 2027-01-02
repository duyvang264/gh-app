import { afterEach, expect, it, vi } from "vitest";
import { render, screen, cleanup, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { App } from "./App";
import { fixture, id } from "./fixture";
import { patients, RestError } from "./rest";

afterEach(cleanup);
const alpha = fixture("ALPHA");
const path = "/patients/" + id;
function page(route: string, props: React.ComponentProps<typeof App>) {
  return (
    <MemoryRouter initialEntries={[route]}>
      <App {...props} />
    </MemoryRouter>
  );
}
it.each([
  ["/patients", "Bệnh nhân"],
  [path, "Chi tiết bệnh nhân"],
  ["/patients/new", "Thêm bệnh nhân"],
  [path + "/edit", "Sửa bệnh nhân"],
])("opens %s", async (route, title) => {
  const transport = vi.fn(alpha.transport);
  render(page(route, { ...alpha, transport }));
  screen.getByRole("heading", { name: title });
  if (route.endsWith("/new")) expect(transport).not.toHaveBeenCalled();
  else await screen.findByText("Mẫu A");
});
it.each(["/patients", path, "/patients/new", path + "/edit"])(
  "guards %s before fetching",
  (route) => {
    const transport = vi.fn(alpha.transport);
    render(
      page(route, {
        transport,
        session: { ...alpha.session, permissions: [] },
      }),
    );
    screen.getByRole("alert");
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    expect(transport).not.toHaveBeenCalled();
  },
);
it("drops rendered data on permission loss and logout", async () => {
  const view = render(page(path, alpha));
  await screen.findByText("Mẫu A");
  view.rerender(
    page(path, { ...alpha, session: { ...alpha.session, permissions: [] } }),
  );
  expect(screen.queryByText("Mẫu A")).toBeNull();
  view.rerender(page(path, { session: null }));
  screen.getByText("Vui lòng đăng nhập");
});
it.each(["principal", "tenantId"])(
  "aborts late results on %s change",
  async (key) => {
    const pending = Promise.withResolvers<Response>();
    const beta = fixture("BETA");
    const transport = vi
      .fn<typeof fetch>(beta.transport)
      .mockReturnValueOnce(pending.promise);
    const view = render(page(path, { ...alpha, transport }));
    const signal = transport.mock.calls[0][1]?.signal;
    view.rerender(
      page(path, { session: { ...alpha.session, [key]: "BETA" }, transport }),
    );
    expect(signal?.aborted).toBe(true);
    await screen.findByText("Mẫu B");
    await act(async () =>
      pending.resolve(await alpha.transport("/api/v1" + path)),
    );
    expect(screen.queryByText("Mẫu A")).toBeNull();
  },
);
it.each([
  [401, "login"],
  [403, "denied"],
  [404, "missing"],
  [409, "conflict"],
] as const)("maps %i", async (status, kind) => {
  const errors = [{ code: "GH-PAT-004", field: "Patient.name" }];
  const denied = vi.fn();
  const api = patients(
    alpha.session,
    async () => Response.json({ errors }, { status }),
    "/api/v1",
    denied,
  );
  await expect(
    api.detail(id, new AbortController().signal),
  ).rejects.toMatchObject({ kind, errors });
  expect(denied.mock.calls).toEqual(
    status === 401 || status === 403 ? [[status]] : [],
  );
});
it("keeps blocked deletion distinct from a stale version", () => {
  expect(new RestError(409, [{ code: "GH-PAT-053" }]).kind).toBe("failure");
});
it("restricts bearer requests to same-origin paths", () => {
  expect(() => patients(alpha.session, fetch, "//other.test")).toThrow();
});
