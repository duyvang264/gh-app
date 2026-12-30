import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip } from "./Tooltip";

const buttonVariants = cva(
  "type-strong relative inline-flex shrink-0 items-center justify-center gap-2 rounded-md disabled:cursor-not-allowed [&_svg]:size-icon-md",
  {
    variants: {
      variant: {
        primary:
          "bg-primary text-primary-foreground enabled:hover:bg-primary-hover enabled:active:bg-primary-active disabled:bg-disabled disabled:text-disabled-text",
        secondary:
          "border border-input bg-card enabled:hover:bg-accent enabled:active:bg-secondary focus-visible:border-ring disabled:border-border disabled:text-text-disabled",
        destructive:
          "bg-destructive text-destructive-foreground enabled:hover:bg-destructive-hover enabled:active:bg-destructive-hover disabled:bg-disabled disabled:text-disabled-text",
        ghost:
          "text-text-secondary enabled:hover:bg-accent enabled:hover:text-foreground enabled:active:bg-secondary disabled:text-text-disabled",
      },
      size: {
        sm: "min-h-control-sm px-3 [&_svg]:size-icon-sm",
        md: "min-h-control-md px-4",
        lg: "min-h-control-lg px-5",
      },
      icon: { true: "aspect-square p-0" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);
type Props = ComponentProps<"button"> &
  Omit<VariantProps<typeof buttonVariants>, "icon"> & {
    loading?: boolean;
    iconLabel?: string;
  };
export function Button({
  variant,
  size,
  iconLabel,
  loading,
  className,
  type = "button",
  children,
  onClick,
  disabled,
  ...props
}: Props) {
  const button = (
    <button
      {...props}
      type={type}
      data-slot="button"
      aria-label={iconLabel ?? props["aria-label"]}
      disabled={disabled && !loading}
      aria-busy={loading || undefined}
      onClick={(e) => {
        if (loading) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        onClick?.(e);
      }}
      className={cn(
        buttonVariants({
          variant: variant ?? (iconLabel ? "ghost" : "primary"),
          size,
          icon: !!iconLabel,
        }),
        className,
      )}
    >
      {loading !== undefined && !iconLabel && (
        <LoaderCircle
          aria-hidden
          className={loading ? "motion-safe:animate-spin" : "invisible"}
        />
      )}
      {loading && iconLabel ? (
        <LoaderCircle aria-hidden className="motion-safe:animate-spin" />
      ) : (
        children
      )}
    </button>
  );
  return iconLabel ? <Tooltip label={iconLabel}>{button}</Tooltip> : button;
}
