import { message } from "../../messages";
import { createContext, useContext, type ReactNode } from "react";
import type { Can, Row } from "../../patient";
import { RestError, type Api } from "../../rest";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
export const PatientContext = createContext<{
  api: Api;
  can: Can;
  issuer: string;
  notice: (text: string) => void;
  signal: AbortSignal;
} | null>(null);
export function usePatients() {
  return useContext(PatientContext)!;
}
export const control =
  "min-h-control-md min-w-0 w-full rounded-md border border-input bg-card px-3 aria-invalid:border-border-error";
export function Status({ row }: { row: Row }) {
  return (
    <span className="flex flex-wrap gap-2">
      <Badge tone={row.active ? "success" : "neutral"}>
        {row.active ? "Đang hoạt động" : "Ngừng hoạt động"}
      </Badge>
      {row.deceased && <Badge tone="neutral">Đã mất</Badge>}
    </span>
  );
}
export function Card({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-lg border bg-card p-4 shadow-sm">
      <h2 className="mb-4">{title}</h2>
      {children}
    </section>
  );
}
export function Failure({
  error,
  retry,
}: {
  error: unknown;
  retry?: () => void;
}) {
  const kind = error instanceof RestError ? error.kind : "failure";
  return (
    <div
      role="alert"
      className="grid justify-items-start gap-3 rounded-lg border bg-card p-6"
    >
      {message(kind)}
      {retry && kind === "failure" && (
        <Button variant="secondary" onClick={retry}>
          Thử lại
        </Button>
      )}
    </div>
  );
}
