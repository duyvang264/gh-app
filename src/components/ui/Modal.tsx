import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Button } from "./Button";
import { cn } from "@/lib/utils";

type Props = {
  trigger?: ReactElement;
  cancelLabel?: string;
  safeFocus?: boolean;
  locked?: boolean;
  returnTo?: HTMLElement | null;
  title: string;
  identifier: string;
  children: ReactNode;
  size?: "sm" | "md" | "lg";
  onOpenChange?: (open: boolean) => void;
  open?: boolean;
  submitting?: boolean;
  error?: string;
} & (
  | { variant: "detail" }
  | {
      variant: "form" | "confirm";
      action: string;
      destructive?: boolean;
      onConfirm: () => void;
    }
);
export function Modal(props: Props) {
  const {
    trigger,
    title,
    identifier,
    children,
    size = "md",
    submitting,
    error,
  } = props;
  return (
    <Dialog.Root
      open={props.open}
      onOpenChange={props.locked ? () => {} : props.onOpenChange}
    >
      {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 flex items-center justify-center bg-overlay md:p-6">
          <Dialog.Content
            data-slot="dialog-content"
            onOpenAutoFocus={(e) => {
              if (props.safeFocus) {
                e.preventDefault();
                document
                  .querySelector<HTMLButtonElement>("[data-safe]")
                  ?.focus();
              }
            }}
            onCloseAutoFocus={(e) => {
              if (!trigger) {
                e.preventDefault();
                (props.returnTo?.isConnected
                  ? props.returnTo
                  : document.querySelector<HTMLElement>("main a,main button")
                )?.focus();
              }
            }}
            className={cn(
              "flex min-h-0 min-w-0 size-full max-h-full flex-col bg-card shadow-lg md:h-auto md:rounded-xl",
              size === "sm" ? "md:max-w-modal-sm" : "md:max-w-modal-md",
              size === "lg" && "lg:max-w-modal-lg",
            )}
            onEscapeKeyDown={(e) => {
              if (submitting) e.preventDefault();
            }}
          >
            <header className="flex items-center justify-between gap-3 border-b p-4">
              <div>
                <Dialog.Title className="type-section">{title}</Dialog.Title>
                <Dialog.Description className="type-data text-text-secondary">
                  {identifier}
                </Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <Button disabled={props.locked} iconLabel={"Đóng " + title}>
                  <X aria-hidden />
                </Button>
              </Dialog.Close>
            </header>
            <div className="min-h-0 grow overflow-auto p-6">
              <p className="type-strong mb-3">{identifier}</p>
              {children}
              {error && (
                <p role="alert" className="text-destructive">
                  {error}
                </p>
              )}
            </div>
            <footer className="flex flex-wrap justify-end gap-3 border-t p-4">
              <Dialog.Close asChild>
                <Button
                  data-safe=""
                  disabled={props.locked}
                  variant="secondary"
                  className="max-md:min-h-control-lg"
                >
                  {props.variant === "detail"
                    ? "Đóng"
                    : (props.cancelLabel ?? "Hủy")}
                </Button>
              </Dialog.Close>
              {props.variant !== "detail" && (
                <Button
                  className="max-md:min-h-control-lg max-md:w-full"
                  variant={props.destructive ? "destructive" : "primary"}
                  loading={submitting ?? false}
                  onClick={props.onConfirm}
                >
                  {props.action}
                </Button>
              )}
            </footer>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
