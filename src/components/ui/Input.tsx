import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
export function Input({
  className,
  density = "md",
  type = "text",
  ...props
}: Omit<ComponentProps<"input">, "type"> & {
  type?: "text" | "number" | "email" | "tel";
  density?: "sm" | "md";
}) {
  return (
    <input
      type={type}
      data-slot="input"
      {...props}
      className={cn(
        "min-w-0 w-full rounded-md border border-input bg-card px-3 placeholder:text-muted-foreground focus:border-ring aria-invalid:border-border-error disabled:bg-muted disabled:text-disabled-text read-only:bg-background",
        density === "sm" ? "h-control-md md:h-control-sm" : "h-control-md",
        type === "number" && "type-data text-right",
        className,
      )}
    />
  );
}
