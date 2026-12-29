import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, within, waitFor } from "storybook/test";
import { Button } from "./Button";
import { Modal } from "./Modal";
import { FormField } from "./FormField";
import { Input } from "./Input";
const meta = {
  title: "GoldHealth/Modal",
  component: Modal,
  args: {
    variant: "confirm",
    trigger: <Button variant="secondary">Mở</Button>,
    title: "Xóa hồ sơ",
    identifier: "Mẫu A · DEMO-01",
    children: "Thao tác này không thể hoàn tác.",
    destructive: true,
    action: "Xóa hồ sơ",
    onConfirm: fn(),
  },
} satisfies Meta<typeof Modal>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Confirm: Story = {
  play: async ({ canvas, userEvent }) => {
    const trigger = canvas.getByRole("button");
    await userEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "Xóa hồ sơ" });
    await expect(dialog).toHaveAccessibleDescription("Mẫu A · DEMO-01");
    await waitFor(() =>
      expect(dialog.contains(document.activeElement)).toBe(true),
    );
    await userEvent.tab({ shift: true });
    await expect(
      within(dialog).getByRole("button", { name: "Xóa hồ sơ" }),
    ).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};
export const Detail: Story = {
  args: {
    variant: "detail",
    title: "Thông tin",
    size: "lg",
    children: "Hồ sơ tổng hợp",
  },
};
const formArgs = {
  variant: "form" as const,
  onConfirm: fn(),
  title: "Ghi chú",
  size: "sm" as const,
  action: "Lưu",
  destructive: false,
  children: <FormField label="Nội dung">{(c) => <Input {...c} />}</FormField>,
};
export const Form: Story = { args: formArgs };
export const Submitting: Story = {
  args: { ...formArgs, submitting: true },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button"));
    const dialog = within(await screen.findByRole("dialog"));
    await userEvent.click(dialog.getByRole("button", { busy: true }));
    await expect(formArgs.onConfirm).not.toHaveBeenCalled();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(dialog.getByRole("button", { name: "Hủy" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  },
};
export const Failure: Story = {
  args: { ...formArgs, error: "Không thể lưu. Vui lòng thử lại.", open: true },
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await expect(dialog.getBoundingClientRect().width).toBe(
      window.innerWidth < 768 ? window.innerWidth : 400,
    );
    await expect(within(dialog).getByRole("alert")).toBeVisible();
  },
};
