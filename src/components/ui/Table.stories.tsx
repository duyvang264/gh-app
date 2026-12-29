import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn } from "storybook/test";
import type { SortingState } from "@tanstack/react-table";
import { Badge } from "./Badge";
import { Table } from "./Table";

const data = [
  { id: "A", name: "Mẫu A" },
  { id: "B", name: "Mẫu B" },
];
const Grid = Table<(typeof data)[number]>;
const meta = {
  title: "GoldHealth/Table",
  component: Grid,
  args: {
    label: "Hồ sơ mẫu",
    state: "populated",
    rows: data,
    rowId: (row) => row.id,
    total: data.length,
    columns: [
      {
        id: "name",
        accessorKey: "name",
        header: "Họ tên",
        sortDescFirst: false,
      },
      {
        id: "status",
        header: "Trạng thái",
        cell: () => <Badge tone="success">Đang hoạt động</Badge>,
      },
      {
        id: "id",
        accessorKey: "id",
        header: "Mã",
        detail: true,
        enableSorting: false,
      },
    ],
    onRetry: fn(),
    onReset: fn(),
  },
} satisfies Meta<typeof Grid>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Populated: Story = {
  render: function Sorted(args) {
    const [sorting, setSorting] = useState<SortingState>([]);
    return (
      <Grid
        {...args}
        rows={sorting[0]?.desc ? [...data].reverse() : data}
        sorting={sorting}
        onSortingChange={setSorting}
      />
    );
  },
  play: async ({ canvas, userEvent }) => {
    const sort = canvas.getByRole("button", { name: "Họ tên" });
    await userEvent.tab();
    await expect(sort).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect(canvas.getByRole("status")).toHaveTextContent("tăng dần");
    await userEvent.keyboard(" ");
    await expect(canvas.getAllByRole("rowheader")[0]).toHaveTextContent(
      "Mẫu B",
    );
  },
};
export const Compact: Story = {
  args: { compact: true },
  play: async ({ canvas }) => {
    const table = canvas.getByRole("table");
    await expect(getComputedStyle(table).display).toBe(
      window.innerWidth < 768 ? "block" : "table",
    );
    const details = table.querySelector("td:last-child")!;
    await expect(getComputedStyle(details).display === "none").toBe(
      window.innerWidth >= 768 && window.innerWidth < 1024,
    );
  },
};
export const Loading: Story = { args: { state: "loading" } };
export const Empty: Story = { args: { state: "empty" } };
export const NoResults: Story = {
  args: { state: "noResults" },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Xóa bộ lọc" }));
    await expect(args.onReset).toHaveBeenCalledOnce();
  },
};
export const ErrorState: Story = {
  args: { state: "error" },
  play: async ({ args, userEvent, canvas }) => {
    await expect(canvas.getByRole("alert")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Thử lại" }));
    await expect(args.onRetry).toHaveBeenCalledOnce();
  },
};
