import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Button } from "./Button";
import { FormField } from "./FormField";
import { Input } from "./Input";
afterEach(cleanup);

it("prevents an implicit submit while keeping a pending submitter focusable", () => {
  const submit = vi.fn((e) => e.preventDefault());
  render(
    <form onSubmit={submit}>
      <Button type="submit" loading>
        Lưu
      </Button>
    </form>,
  );
  const button = screen.getByRole("button", { name: "Lưu", busy: true });
  button.focus();
  fireEvent.click(button);
  expect(document.activeElement).toBe(button);
  expect(submit).not.toHaveBeenCalled();
});

it("keeps separate descriptions for repeated controls", () => {
  render(
    <>
      {["A", "B"].map((id, index) => (
        <FormField
          key={id}
          label={"Mẫu " + id}
          helper={"Gợi ý " + id}
          error={index ? "Nhập lại B" : undefined}
        >
          {(control) => <Input {...control} />}
        </FormField>
      ))}
    </>,
  );
  const [first, second] = screen.getAllByRole("textbox");
  expect(first.id).not.toBe(second.id);
  expect(screen.getByLabelText("Mẫu B")).toBe(second);
  expect(
    document.getElementById(first.getAttribute("aria-describedby")!)
      ?.textContent,
  ).toBe("Gợi ý A");
  expect(screen.getByRole("alert").id).toBe(
    second.getAttribute("aria-describedby"),
  );
  expect(screen.queryByText("Gợi ý B")).toBeNull();
});
