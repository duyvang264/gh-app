import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type OnChangeFn,
  type SortingState,
  type ColumnDef,
} from "@tanstack/react-table";
import { cn } from "@/lib/utils";
import { Button } from "./Button";
import type { ReactNode } from "react";

type Column<T> = ColumnDef<T> & {
  header: string;
  id: string;
  detail?: boolean;
};
type Props<T> = {
  onRow?: (row: T) => void;
  label: string;
  columns: Column<T>[];
  rows: T[];
  rowId: (row: T) => string;
  total: number;
  state: "loading" | "empty" | "noResults" | "error" | "populated";
  compact?: boolean;
  toolbar?: ReactNode;
  footer?: ReactNode;
  sorting?: SortingState;
  onSortingChange?: OnChangeFn<SortingState>;
  onRetry?: () => void;
  onReset?: () => void;
};

export function Table<T>({
  onRow,
  label,
  columns,
  rows,
  rowId,
  total,
  state,
  compact,
  toolbar,
  footer,
  sorting = [],
  onSortingChange,
  onRetry,
  onReset,
}: Props<T>) {
  const table = useReactTable({
    columns,
    data: rows,
    getRowId: rowId,
    getCoreRowModel: getCoreRowModel(),
    state: { sorting },
    manualSorting: true,
    enableSortingRemoval: false,
    manualPagination: true,
    enableMultiSort: false,
    onSortingChange,
  });
  const height = compact ? "md:h-row-compact" : "md:h-row-default";
  const sorted = columns.find((c) => c.id === sorting[0]?.id);
  const visibility = (index: number) =>
    columns[index].detail ? "md:max-lg:hidden" : "";
  return (
    <section
      aria-label={label}
      className="min-w-0 rounded-lg border bg-card shadow-sm"
    >
      {toolbar && (
        <div className="flex flex-wrap items-end gap-3 p-4">{toolbar}</div>
      )}
      {onSortingChange && onRow && (
        <label className="flex items-center gap-2 p-3 lg:hidden">
          Sắp xếp
          <select
            className="min-h-control-md min-w-0 rounded-md border border-input bg-card px-2"
            value={sorting[0] ? sorting[0].id + ":" + sorting[0].desc : ""}
            onChange={(e) => {
              const [id, desc] = e.target.value.split(":");
              onSortingChange([{ id, desc: desc === "true" }]);
            }}
          >
            {!sorting.length && <option value="">Mặc định</option>}
            {table
              .getFlatHeaders()
              .filter((h) => h.column.getCanSort())
              .flatMap((h) =>
                [false, true].map((desc) => (
                  <option key={h.id + desc} value={h.id + ":" + desc}>
                    {h.column.columnDef.header as string} {desc ? "↓" : "↑"}
                  </option>
                )),
              )}
          </select>
        </label>
      )}
      <div className="overflow-x-auto md:max-h-[calc(100dvh-var(--spacing-header-default)*4)]">
        <table
          data-slot="table"
          aria-label={label}
          aria-busy={state === "loading"}
          className="w-full text-left max-md:block"
        >
          <thead
            className={cn(
              "md:sticky md:top-0 bg-muted text-text-secondary",
              onRow ? "max-md:hidden" : "max-md:block",
            )}
          >
            <tr className={cn(height, "max-md:flex max-md:flex-wrap")}>
              {table.getFlatHeaders().map(({ column }, i) => {
                const sort = column.getIsSorted();
                const sortable = onSortingChange && column.getCanSort();
                return (
                  <th
                    scope="col"
                    key={column.id}
                    aria-sort={
                      sort
                        ? sort === "asc"
                          ? "ascending"
                          : "descending"
                        : undefined
                    }
                    className={cn(
                      "type-label px-3 py-1",
                      visibility(i),
                      !sortable && "max-md:sr-only",
                      i === 0 && "md:sticky md:left-0 md:bg-muted",
                    )}
                  >
                    {sortable ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={column.getToggleSortingHandler()}
                      >
                        {columns[i].header}
                        <span aria-hidden>
                          {sort === "asc" ? "↑" : sort === "desc" ? "↓" : "↕"}
                        </span>
                      </Button>
                    ) : (
                      columns[i].header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="max-md:grid max-md:gap-3 max-md:bg-background">
            {state === "loading" &&
              Array.from({ length: 3 }, (_, n) => (
                <tr key={n} className={height}>
                  {columns.map((c, i) => (
                    <td key={c.id} className={cn("px-3", visibility(i))}>
                      <div className="h-4 rounded-sm bg-muted" />
                    </td>
                  ))}
                </tr>
              ))}
            {state === "populated" &&
              table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  onClick={(e) => {
                    if (
                      !(e.target as Element).closest(
                        "button,a,input,select,summary,[role=menu]",
                      ) &&
                      !window.getSelection()?.toString()
                    )
                      onRow?.(row.original);
                  }}
                  className={cn(
                    height,
                    onRow && "cursor-pointer",
                    "border-t bg-card hover:bg-accent focus-within:bg-surface-selected max-md:grid max-md:gap-2 max-md:rounded-lg max-md:p-4",
                  )}
                >
                  {row.getVisibleCells().map((cell, i) => {
                    const value = flexRender(
                      cell.column.columnDef.cell,
                      cell.getContext(),
                    );
                    return i === 0 ? (
                      <th
                        scope="row"
                        key={cell.id}
                        className="type-strong bg-inherit md:sticky md:left-0 md:px-3 md:py-3"
                      >
                        {value}
                      </th>
                    ) : (
                      <td
                        key={cell.id}
                        className={cn("md:px-3 md:py-3", visibility(i))}
                      >
                        <span className="type-caption mr-2 text-text-secondary md:hidden">
                          {columns[i].header}
                        </span>
                        {value}
                      </td>
                    );
                  })}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <footer className="flex flex-wrap items-center gap-3 border-t p-4">
        <span role={state === "error" ? "alert" : "status"}>
          {state === "populated"
            ? [
                "Tổng số " + total,
                sorted &&
                  sorted.header +
                    " " +
                    (sorting[0].desc ? "giảm dần" : "tăng dần"),
              ]
                .filter(Boolean)
                .join(" · ")
            : {
                loading: "Đang tải",
                empty: "Chưa có hồ sơ",
                noResults: "Không có kết quả phù hợp",
                error: "Không thể tải dữ liệu",
              }[state]}
        </span>
        {state === "error" && onRetry && (
          <Button variant="secondary" onClick={onRetry}>
            Thử lại
          </Button>
        )}
        {state === "noResults" && onReset && (
          <Button variant="secondary" onClick={onReset}>
            Xóa bộ lọc
          </Button>
        )}
        {state === "populated" && footer}
      </footer>
    </section>
  );
}
