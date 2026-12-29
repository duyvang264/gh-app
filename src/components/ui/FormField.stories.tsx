import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Input } from "./Input";
import { FormField } from "./FormField";
import { Button } from "./Button";
const meta = {
  title: "GoldHealth/FormField",
  component: FormField,
  args: {
    label: "Họ tên",
    helper: "Nhập họ và tên",
    children: (control) => <Input {...control} />,
  },
} satisfies Meta<typeof FormField>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Inline: Story = {
  args: {
    variant: "inline",
    children: (control) => <Input {...control} readOnly value="Mẫu A" />,
  },
  play: async ({ canvas }) => {
    const input = canvas.getByRole("textbox");
    const label = canvas.getByText("Họ tên");
    await expect(input.hasAttribute("readonly")).toBe(true);
    await expect(
      label.getBoundingClientRect().right <= input.getBoundingClientRect().left,
    ).toBe(window.innerWidth >= 1024);
  },
};
export const Disabled: Story = {
  args: { children: (control) => <Input {...control} disabled /> },
};
export const Inset: Story = {
  args: {
    variant: "inset",
    children: (control) => <Input {...control} density="sm" />,
  },
};
const schema = z.object({
  name: z.string().trim().min(1, "Vui lòng nhập họ tên"),
});
export const Validation: Story = {
  render: function Demo(args) {
    const {
      register,
      handleSubmit,
      formState: { errors },
    } = useForm({ resolver: zodResolver(schema) });
    return (
      <form className="grid gap-6" noValidate onSubmit={handleSubmit(() => {})}>
        <FormField {...args} required error={errors.name?.message}>
          {(control) => <Input {...control} {...register("name")} />}
        </FormField>
        <Button type="submit">Lưu</Button>
      </form>
    );
  },
  play: async ({ canvas, userEvent }) => {
    const input = canvas.getByRole("textbox", { name: /Họ tên/ });
    await expect(input).toBeRequired();
    await userEvent.click(canvas.getByRole("button"));
    await canvas.findByRole("alert");
    await expect(input).toHaveAccessibleDescription("Vui lòng nhập họ tên");
    await expect(input).toHaveFocus();
    await userEvent.type(input, "Mẫu");
    await expect(input).toHaveAccessibleDescription("Nhập họ và tên");
  },
};
