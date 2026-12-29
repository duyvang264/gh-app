import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen } from "storybook/test";
import { Plus } from "lucide-react";
import { Button } from "./Button";
const meta = {
  component: Button,
  title: "GoldHealth/Button",
  args: { children: "Lưu", onClick: fn() },
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Primary: Story = {
  play: async ({ canvas, userEvent, args }) => {
    const button = canvas.getByRole("button");
    await userEvent.tab();
    await expect(button).toHaveFocus();
    await expect(button).toHaveStyle({
      borderRadius: "6px",
      fontSize: "14px",
      minHeight: "40px",
    });
    await userEvent.keyboard("{Enter} ");
    await expect(args.onClick).toHaveBeenCalledTimes(2);
  },
};
export const Disabled: Story = {
  args: { disabled: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button")).toBeDisabled();
  },
};
export const Loading: Story = {
  args: { loading: true },
  play: async ({ canvas, args, userEvent }) => {
    const button = canvas.getByRole("button", { busy: true });
    await userEvent.click(button);
    await userEvent.keyboard("{Enter}");
    await expect(button).toHaveFocus();
    await expect(args.onClick).not.toHaveBeenCalled();
  },
};
export const Icon: Story = {
  args: { iconLabel: "Thêm hồ sơ mẫu", children: <Plus aria-hidden /> },
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await screen.findByRole("tooltip");
    await userEvent.keyboard("{Escape}");
    await expect(
      canvas.getByRole("button", { name: "Thêm hồ sơ mẫu" }),
    ).toHaveFocus();
  },
};
export const Variants: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3 bg-card p-4">
      <Button size="sm" variant="ghost">
        Chi tiết
      </Button>
      <Button variant="secondary">Hủy</Button>
      <Button size="lg" variant="destructive">
        Xóa hồ sơ
      </Button>
    </div>
  ),
};
