import { cn } from "@/lib/utils";
const tones = {
  success: ["bg-success-50 text-success-700", "bg-success-500"],
  warning: ["bg-warning-50 text-warning-700", "bg-warning-500"],
  error: ["bg-error-50 text-error-700", "bg-error-500"],
  info: ["bg-primary-subtle text-text-link", "bg-primary"],
  neutral: ["bg-muted text-text-secondary", "bg-text-secondary"],
};
export function Badge({
  tone,
  children,
  solid = false,
  size = "sm",
}: {
  tone: keyof typeof tones;
  children: string;
  solid?: boolean;
  size?: "sm" | "md";
}) {
  return (
    <span
      data-slot="badge"
      className={cn(
        "inline-flex items-center rounded-full px-2",
        size === "sm" ? "type-caption min-h-5" : "type-strong min-h-6",
        solid ? "text-primary-foreground" : "",
        tones[tone][Number(solid)],
      )}
    >
      {children}
    </span>
  );
}
