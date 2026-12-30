import type { Meta, StoryObj } from "@storybook/react-vite";
import { Badge } from "./Badge";
const meta = {
  title: "GoldHealth/Badge",
  component: Badge,
  args: { tone: "success", children: "Đang hoạt động" },
} satisfies Meta<typeof Badge>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Subtle: Story = {
  render: (args) => (
    <div className="flex flex-wrap gap-2">
      <Badge {...args} />
      <Badge {...args} tone="warning">
        Chờ xác nhận
      </Badge>
      <Badge {...args} tone="error">
        Đã hủy
      </Badge>
      <Badge {...args} tone="info">
        Đang xử lý
      </Badge>
      <Badge {...args} tone="neutral">
        Hồ sơ
      </Badge>
    </div>
  ),
};
export const Solid: Story = { ...Subtle, args: { solid: true, size: "md" } };
