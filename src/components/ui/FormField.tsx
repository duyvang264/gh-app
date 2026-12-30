import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";
type Control = {
  id: string;
  required: boolean;
  "aria-invalid": boolean;
  "aria-describedby"?: string;
};
type Props = {
  label: string;
  helper?: string;
  error?: string;
  required?: boolean;
  variant?: "stacked" | "inline" | "inset";
  children: (control: Control) => ReactNode;
};
export function FormField({
  label,
  helper,
  error,
  required = false,
  variant = "stacked",
  children,
}: Props) {
  const id = useId(),
    message = error || helper;
  const inset = variant === "inset";
  return (
    <div>
      <div
        className={cn(
          "grid min-w-0 gap-2",
          variant === "inline" && "lg:grid-cols-2",
          inset &&
            "md:flex md:items-center md:rounded-md md:border md:border-input md:bg-card md:pl-3 md:has-focus-visible:outline-2 md:has-focus-visible:outline-ring md:has-focus-visible:shadow-focus md:[&_input]:border-0 md:[&_input]:focus-visible:shadow-none md:[&_input]:focus-visible:outline-none",
          inset && error && "md:border-border-error",
        )}
      >
        <label
          htmlFor={id}
          className={cn(
            "type-label",
            variant === "inline" && "lg:pt-2 lg:text-right",
          )}
        >
          {label} {required && <span>(bắt buộc)</span>}
        </label>
        <div className="min-w-0 grow">
          {children({
            id,
            required,
            "aria-invalid": !!error,
            "aria-describedby": message ? id + "-message" : undefined,
          })}
        </div>
      </div>
      {message && (
        <p
          id={id + "-message"}
          role={error ? "alert" : undefined}
          className={cn(
            "type-caption mt-1",
            error ? "text-destructive" : "text-muted-foreground",
            variant === "inline" && "lg:ml-auto lg:w-1/2 lg:pl-1",
          )}
        >
          {message}
        </p>
      )}
    </div>
  );
}
