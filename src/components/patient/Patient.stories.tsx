import { useState } from "react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { expect, screen, within, waitFor } from "storybook/test";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { App } from "../../App";
import { fixture, id } from "../../fixture";

type Mode =
  | "default"
  | "denied"
  | "restricted"
  | "empty"
  | "loading"
  | "failure"
  | "stale"
  | "blocked"
  | "createOnly";
function Demo({
  mode = "default",
  path = "/patients",
}: {
  mode?: Mode;
  path?: string;
}) {
  const [router] = useState(() => {
    const f = fixture(
      "ALPHA",
      mode === "denied"
        ? []
        : mode === "restricted"
          ? ["read", "search", "update"]
          : mode === "createOnly"
            ? ["create"]
            : undefined,
    );
    const transport: typeof fetch = async (url, init) => {
      if (mode === "empty")
        return Response.json({
          content: [],
          page: { number: 0, size: 20, totalElements: 0, totalPages: 0 },
        });
      if (mode === "loading")
        return new Promise((_, reject) =>
          init?.signal?.addEventListener("abort", () =>
            reject(new Error("aborted")),
          ),
        );
      if (mode === "failure") return new Response(null, { status: 500 });
      if (mode === "stale" && init?.method === "PUT")
        return Response.json(
          { errors: [{ code: "GH-PAT-004" }] },
          { status: 409 },
        );
      return f.transport(url, init);
    };
    return createMemoryRouter(
      [{ path: "*", element: <App {...f} transport={transport} /> }],
      { initialEntries: [path] },
    );
  });
  return <RouterProvider router={router} />;
}
const meta = { component: Demo, title: "Patient/Registry" } satisfies Meta<
  typeof Demo
>;
export default meta;
type Story = StoryObj<typeof meta>;
const record = "/patients/" + id;
export const List: Story = {
  play: async ({ canvas, userEvent }) => {
    await canvas.findByText("Mẫu A");
    await userEvent.click(canvas.getByRole("button", { name: "Sau" }));
    await canvas.findByText("21–24 / 24");
    await userEvent.type(
      canvas.getByRole("textbox", { name: "Tìm bệnh nhân" }),
      "MRN-00000001",
    );
    await canvas.findByText("1–1 / 1");
    await userEvent.click(canvas.getByText("Mẫu A"));
    await canvas.findByRole("heading", { name: "Thông tin cá nhân" });
  },
};
export const NoResults: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(
      canvas.getByRole("textbox", { name: "Tìm bệnh nhân" }),
      "zzz",
    );
    await canvas.findByText("Không có kết quả phù hợp");
  },
};
export const Loading: Story = { args: { mode: "loading" } };
export const Empty: Story = { args: { mode: "empty" } };
export const ErrorState: Story = { args: { mode: "failure" } };
export const Denied: Story = { args: { mode: "denied" } };
export const Detail: Story = {
  args: { path: record },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole("button", { name: "Nhật ký" }),
    );
    await canvas.findByRole("heading", { name: "Nhật ký" });
  },
};
export const RestrictedEdit: Story = {
  args: { path: record + "/edit", mode: "restricted" },
  play: async ({ canvas }) => {
    await canvas.findByText("Mẫu A");
    await expect(canvas.queryByText("Người liên hệ")).toBeNull();
    await expect(canvas.queryByText("Hôn nhân")).toBeNull();
  },
};
export const Create: Story = {
  args: { path: "/patients/new", mode: "createOnly" },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole("textbox", { name: "Họ" }), "Mẫu");
    await userEvent.click(canvas.getByRole("button", { name: "Lưu hồ sơ" }));
    await canvas.findByText("Đã lưu hồ sơ.");
  },
};
export const Conflict: Story = {
  args: { path: record + "/edit", mode: "stale" },
  play: async ({ canvas, userEvent }) => {
    const name = within(
      await canvas.findByRole("group", { name: "họ tên 1" }),
    ).getByRole("textbox", { name: "Họ" });
    await userEvent.type(name, " demo");
    await userEvent.click(canvas.getByRole("button", { name: "Lưu hồ sơ" }));
    const modal = within(await screen.findByRole("dialog"));
    await userEvent.click(modal.getByRole("button", { name: "Giữ bản nháp" }));
    await expect(name).toHaveValue("Mẫu A demo");
    await userEvent.click(canvas.getByRole("button", { name: "Hủy" }));
    await userEvent.click(
      await screen.findByRole("button", { name: "Bỏ thay đổi" }),
    );
    await canvas.findByRole("heading", { name: "Chi tiết bệnh nhân" });
  },
};
export const BlockedDelete: Story = {
  args: { path: record.slice(0, -1) + "3" },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole("button", { name: /Thao tác với/ }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Xóa hồ sơ" }),
    );
    const modal = within(await screen.findByRole("dialog"));
    await userEvent.click(modal.getByRole("button", { name: "Xóa hồ sơ" }));
    await waitFor(() =>
      expect(
        modal.getByText("Không thể xóa hồ sơ đang được tham chiếu."),
      ).toBeVisible(),
    );
  },
};

export const VersionAfterEdit: Story = {
  args: { path: record + "/edit" },
  play: async ({ canvas, userEvent }) => {
    const dob = await canvas.findByRole("textbox", { name: "Ngày sinh" });
    await userEvent.clear(dob);
    await userEvent.type(dob, "2001-02");
    await userEvent.click(canvas.getByRole("button", { name: "Lưu hồ sơ" }));
    await userEvent.click(
      await canvas.findByRole("button", { name: /Thao tác với/ }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Ngừng hoạt động" }),
    );
    const dialog = within(await screen.findByRole("dialog"));
    await userEvent.click(
      dialog.getByRole("button", { name: "Ngừng hoạt động" }),
    );
    await canvas.findByText("Hồ sơ đã ngừng hoạt động.");
  },
};
