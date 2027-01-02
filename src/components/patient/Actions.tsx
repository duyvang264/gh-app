import { useState, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { DropdownMenu as Menu } from "radix-ui";
import { Ellipsis } from "lucide-react";
import { Button } from "../ui/Button";
import { FormField } from "../ui/FormField";
import { Modal } from "../ui/Modal";
import { control, usePatients } from "./shared";
import { project, type Row } from "../../patient";
import { RestError, type Operation } from "../../rest";

const actions = {
  activate: "Kích hoạt",
  deactivate: "Ngừng hoạt động",
  delete: "Xóa hồ sơ",
};
export function Actions({
  row,
  detail = false,
}: {
  row: Row;
  detail?: boolean;
}) {
  const { api, issuer, can, notice, signal } = usePatients(),
    cache = useQueryClient(),
    navigate = useNavigate();
  const [op, set] = useState<Operation>(),
    [reason, explain] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const path = "/patients/" + row.id;
  const reset = () => {
    set(undefined);
    explain("");
    mutation.reset();
  };
  const refresh = async () => {
    await cache.invalidateQueries({ queryKey: ["patient"] });
  };
  const mutation = useMutation({
    mutationFn: async (action: Operation) => {
      if (!row.version || !row.primaryIdentifier) {
        const fresh = project(await api.detail(row.id, signal), issuer);
        if (
          fresh.active !== row.active ||
          fresh.displayName !== row.displayName ||
          fresh.primaryIdentifier !== row.primaryIdentifier ||
          (row.version && fresh.version !== row.version)
        )
          throw new RestError(409, [{ code: "GH-PAT-004" }]);
        if (!fresh.primaryIdentifier) throw new RestError(400);
        return api.change(fresh, action, reason, signal);
      }
      return api.change(row, action, reason, signal);
    },
    onSuccess: async (_, action) => {
      if (signal.aborted) return;
      reset();
      notice(actions[action] + " thành công");
      if (detail && action === "delete") {
        cache.removeQueries({ queryKey: ["patient", row.id] });
        void cache.invalidateQueries({ queryKey: ["patient", "list"] });
        navigate(can("search") ? "/patients" : "/done", { replace: true });
        return;
      }
      await refresh();
    },
  });
  const err = mutation.error;
  const blocked =
    err instanceof RestError && err.errors.some((e) => e.code === "GH-PAT-053");
  const stale = err instanceof RestError && err.kind === "conflict";
  const choices: Operation[] = [];
  if (can("deactivate")) choices.push(row.active ? "deactivate" : "activate");
  if (can("delete")) choices.push("delete");
  const title = stale ? "Phiên bản đã thay đổi" : op ? actions[op] : "";
  return (
    <div className="flex flex-wrap items-center gap-2">
      {!detail && (
        <Link className="inline-flex min-h-control-sm items-center" to={path}>
          Xem
        </Link>
      )}
      {can("update") && (
        <Link
          className="inline-flex min-h-control-sm items-center px-2"
          to={path + "/edit"}
        >
          Sửa
        </Link>
      )}
      {choices.length > 0 && (
        <Menu.Root>
          <Menu.Trigger asChild>
            <Button
              ref={trigger}
              size="sm"
              iconLabel={"Thao tác với " + row.displayName}
            >
              <Ellipsis />
            </Button>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content
              align="end"
              className="rounded-md border bg-card p-2 shadow-md"
            >
              {choices.map((a) => (
                <Menu.Item
                  key={a}
                  onSelect={() => set(a)}
                  className="flex min-h-control-md cursor-pointer items-center rounded-md px-3 data-highlighted:bg-surface-selected"
                >
                  {actions[a]}
                </Menu.Item>
              ))}
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      )}
      {op && (
        <Modal
          open
          safeFocus
          returnTo={trigger.current}
          locked={mutation.isPending}
          submitting={mutation.isPending}
          onOpenChange={(open) => {
            if (!open) reset();
          }}
          title={title}
          identifier={[row.displayName, row.primaryIdentifier]
            .filter(Boolean)
            .join(" · ")}
          {...(blocked
            ? { variant: "detail" }
            : {
                variant: "confirm",
                action: stale ? "Tải bản mới" : title,
                destructive: op === "delete" && !stale,
                onConfirm: () => {
                  if (stale) {
                    reset();
                    void refresh();
                  } else if (!mutation.isPending) mutation.mutate(op);
                },
              })}
          error={
            err && !blocked && !stale
              ? "Thao tác không thành công. Kiểm tra quyền và tải lại hồ sơ."
              : undefined
          }
        >
          {blocked ? (
            "Không thể xóa hồ sơ đang được tham chiếu."
          ) : stale ? (
            "Hãy tải lại và kiểm tra hồ sơ trước khi xác nhận lại."
          ) : (
            <div className="grid gap-4">
              <p>
                {op === "delete"
                  ? "Hồ sơ sẽ bị xóa mềm và không còn trong danh sách."
                  : op === "activate"
                    ? "Cho phép sử dụng lại hồ sơ này?"
                    : "Ngừng sử dụng hồ sơ này? Dữ liệu sẽ được giữ lại."}
              </p>
              <FormField label="Lý do (không bắt buộc)">
                {(c) => (
                  <textarea
                    {...c}
                    className={control}
                    value={reason}
                    disabled={mutation.isPending}
                    onChange={(e) => explain(e.target.value)}
                  />
                )}
              </FormField>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
