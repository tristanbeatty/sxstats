import { useMemo, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";

export function DataTable<T extends object>({
  data,
  columns,
  searchable = false,
  searchPlaceholder = "Filter rows...",
  maxHeight = 520,
  initialSorting = [],
}: {
  data: T[];
  columns: ColumnDef<T, unknown>[];
  searchable?: boolean;
  searchPlaceholder?: string;
  maxHeight?: number;
  initialSorting?: SortingState;
}) {
  const [sorting, setSorting] = useState<SortingState>(initialSorting);
  const [query, setQuery] = useState("");

  const filteredData = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!searchable || !q) return data;
    return data.filter((row) =>
      Object.values(row as Record<string, unknown>).some(
        (v) => v !== null && v !== undefined && String(v).toLowerCase().includes(q),
      ),
    );
  }, [data, query, searchable]);

  const table = useReactTable({
    data: filteredData,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <div className="sx-card overflow-hidden">
      {searchable ? (
        <div
          className="flex items-center gap-2.5 px-4 py-2.5"
          style={{ borderBottom: "1px solid var(--sx-divider-soft)" }}
        >
          <Search className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--sx-ink-3)" }} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full bg-transparent text-[12.5px] focus:outline-none"
            style={{ color: "var(--sx-ink)" }}
          />
          <span
            className="tabular-nums shrink-0 text-[11px] font-medium"
            style={{ color: "var(--sx-ink-3)" }}
          >
            {filteredData.length.toLocaleString()} rows
          </span>
        </div>
      ) : null}
      <div className="overflow-auto" style={{ maxHeight }}>
        <table className="w-full border-collapse text-left text-[12.5px]">
          <thead
            className="sticky top-0 z-10"
            style={{ background: "var(--sx-well)" }}
          >
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} style={{ borderBottom: "1px solid var(--sx-divider-soft)" }}>
                {hg.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  const dir = header.column.getIsSorted();
                  return (
                    <th
                      key={header.id}
                      onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                      className={`sx-th whitespace-nowrap px-3.5 py-2.5 text-[10.5px] font-semibold uppercase tracking-[0.07em] transition-colors ${
                        canSort ? "sx-th-sortable cursor-pointer select-none" : ""
                      }`}
                    >
                      <span className="inline-flex items-center gap-1">
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {canSort ? (
                          dir === "asc" ? (
                            <ArrowUp className="h-3 w-3" style={{ color: "var(--sx-ink)" }} />
                          ) : dir === "desc" ? (
                            <ArrowDown className="h-3 w-3" style={{ color: "var(--sx-ink)" }} />
                          ) : (
                            <ArrowUpDown className="h-3 w-3 opacity-35" />
                          )
                        ) : null}
                      </span>
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-10 text-center text-[13px]"
                  style={{ color: "var(--sx-ink-3)" }}
                >
                  No matching records.
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  className="transition-colors duration-100 hover:bg-[var(--sx-surface-wash)]"
                  style={{ borderBottom: "1px solid var(--sx-divider-soft)" }}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td
                      key={cell.id}
                      className="whitespace-nowrap px-3.5 py-2.5"
                      style={{ color: "var(--sx-ink)" }}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
