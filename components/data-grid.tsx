'use client';

import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type RowSelectionState,
  type SortingState,
} from '@tanstack/react-table';
import { useMemo, useState, type ReactNode } from 'react';
import { t } from '@/lib/i18n';
import type { Locale } from '@/lib/types';
import { cn } from '@/lib/utils';

export interface GridColumn<T> {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number | null;
  size?: number;
}

function pinStyle(column: { getIsPinned: () => false | 'left' | 'right'; getStart: (position: 'left') => number }, background: string) {
  if (column.getIsPinned() !== 'left') return undefined;
  return { position: 'sticky' as const, left: column.getStart('left'), zIndex: 2, background };
}

export function DataGrid<T extends { id: string }>({
  rows,
  columns,
  visible,
  locale,
  caption,
  selectable = false,
  selected,
  onSelectedChange,
  pageSize = 20,
  pinName = true,
  cards = false,
}: {
  rows: T[];
  columns: GridColumn<T>[];
  visible: string[];
  locale: Locale;
  caption: string;
  selectable?: boolean;
  selected?: RowSelectionState;
  onSelectedChange?: (next: RowSelectionState) => void;
  pageSize?: number;
  pinName?: boolean;
  /** Below 768px, one card per row instead of a table that scrolls sideways. Needs a `name` column for the title. */
  cards?: boolean;
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const defs = useMemo<ColumnDef<T>[]>(() => {
    const dataColumns: ColumnDef<T>[] = columns
      .filter((column) => visible.includes(column.id))
      .map((column) => ({
        id: column.id,
        header: column.header,
        size: column.size,
        accessorFn: (row) => column.sortValue?.(row) ?? '',
        cell: ({ row }) => column.cell(row.original),
        sortingFn: (a, b, id) => {
          const left = a.getValue(id);
          const right = b.getValue(id);
          if (typeof left === 'number' && typeof right === 'number') return left - right;
          return String(left).localeCompare(String(right));
        },
      }));
    if (!selectable) return dataColumns;
    const selectColumn: ColumnDef<T> = {
      id: 'select',
      header: ({ table }) => (
        <input
          type="checkbox"
          aria-label={caption}
          checked={table.getIsAllPageRowsSelected()}
          onChange={table.getToggleAllPageRowsSelectedHandler()}
        />
      ),
      cell: ({ row }) => (
        <input type="checkbox" aria-label={row.id} checked={row.getIsSelected()} onChange={row.getToggleSelectedHandler()} />
      ),
      enableSorting: false,
    };
    return [selectColumn, ...dataColumns];
  }, [caption, columns, selectable, visible]);

  const table = useReactTable({
    data: rows,
    columns: defs,
    state: {
      sorting,
      rowSelection: selected ?? {},
      columnPinning: {
        left: [selectable ? 'select' : '', pinName && visible.includes('name') ? 'name' : ''].filter(Boolean),
      },
    },
    onSortingChange: setSorting,
    onRowSelectionChange: (updater) => {
      if (!onSelectedChange) return;
      const next = typeof updater === 'function' ? updater(selected ?? {}) : updater;
      onSelectedChange(next);
    },
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    enableRowSelection: selectable,
    initialState: { pagination: { pageSize }, columnPinning: { left: ['select'] } },
  });

  const page = table.getState().pagination;
  const from = rows.length === 0 ? 0 : page.pageIndex * page.pageSize + 1;
  const to = Math.min(rows.length, (page.pageIndex + 1) * page.pageSize);

  const sortId = sorting[0]?.id ?? '';
  const sortDesc = sorting[0]?.desc ?? false;
  const shown = columns.filter((column) => visible.includes(column.id));

  return (
    <div className="flex h-full min-h-0 flex-col">
      {cards ? (
        <div className="min-h-0 flex-1 overflow-auto md:hidden" data-testid="grid-cards">
          <div className="flex items-center gap-2 border-b border-line bg-muted px-4 py-2 text-[12px] text-tertiary">
            {selectable ? (
              <input
                type="checkbox"
                aria-label={caption}
                checked={table.getIsAllPageRowsSelected()}
                onChange={table.getToggleAllPageRowsSelectedHandler()}
              />
            ) : null}
            <label className="ml-auto flex min-w-0 items-center gap-2">
              {t(locale, 'sortBy')}
              <select
                value={sortId}
                onChange={(event) => setSorting(event.target.value ? [{ id: event.target.value, desc: sortDesc }] : [])}
                className="h-[34px] min-w-0 rounded-[6px] border border-line-strong bg-white px-2 text-[13px] text-foreground"
              >
                <option value="">—</option>
                {shown.map((column) => (
                  <option key={column.id} value={column.id}>{column.header}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="size-[34px] shrink-0 rounded-[6px] border border-line-strong bg-white text-[13px] text-foreground disabled:text-quaternary"
              aria-label={t(locale, sortDesc ? 'sortDescending' : 'sortAscending')}
              disabled={!sortId}
              onClick={() => setSorting([{ id: sortId, desc: !sortDesc }])}
            >
              {sortDesc ? '↓' : '↑'}
            </button>
          </div>
          <ul aria-label={caption}>
            {table.getRowModel().rows.map((row) => {
              const title = columns.find((column) => column.id === 'name');
              return (
                <li key={row.id} className="flex gap-3 border-b border-line px-4 py-3" data-testid="grid-card">
                  {selectable ? (
                    <input type="checkbox" className="mt-0.5 shrink-0 self-start" aria-label={row.id} checked={row.getIsSelected()} onChange={row.getToggleSelectedHandler()} />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] leading-5 font-medium">{title?.cell(row.original)}</p>
                    <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
                      {shown.filter((column) => column.id !== 'name').map((column) => (
                        <div key={column.id} className="min-w-0">
                          <dt className="text-[11px] leading-4 text-tertiary">{column.header}</dt>
                          <dd className="[&>span]:flex-wrap text-[13px] leading-[18px] break-words text-foreground">{column.cell(row.original)}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </li>
              );
            })}
          </ul>
          {rows.length === 0 ? <p className="px-4 py-10 text-center text-[13px] text-tertiary">{t(locale, 'emptyFilter')}</p> : null}
        </div>
      ) : null}
      <div className={cn('min-h-0 overflow-auto', cards && 'max-md:hidden')}>
        <table className="w-max min-w-full border-separate border-spacing-0 text-left">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 z-10 bg-muted">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => (
                  <th
                    key={header.id}
                    scope="col"
                    className={cn(
                      'border-b border-line px-3 text-[12px] leading-4 font-medium text-tertiary',
                      header.column.getCanSort() && 'cursor-pointer',
                    )}
                    data-column={header.column.id}
                    style={{ height: 40, minWidth: header.column.id === 'select' ? 40 : 120, ...pinStyle(header.column, '#F4F5F7') }}
                    onClick={header.column.getToggleSortingHandler()}
                  >
                    {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                    {header.column.getIsSorted() === 'asc' ? ' ↑' : null}
                    {header.column.getIsSorted() === 'desc' ? ' ↓' : null}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id} className="hover:bg-hover" style={{ height: 48 }}>
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} data-column={cell.column.id} className="border-b border-line px-3 text-[13px] leading-[18px] whitespace-nowrap text-foreground" style={pinStyle(cell.column, '#FFFFFF')}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? <p className="px-4 py-10 text-center text-[13px] text-tertiary">{t(locale, 'emptyFilter')}</p> : null}
      </div>
      <div className="flex items-center justify-between border-t border-line px-3 py-2 text-[12px] text-tertiary">
        <span className="tabular">{t(locale, 'pageStatus', { from, to, total: rows.length })}</span>
        <span className="flex gap-2">
          <button type="button" className="rounded-[6px] px-2 py-1 hover:bg-hover disabled:text-quaternary" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}>
            {t(locale, 'previous')}
          </button>
          <button type="button" className="rounded-[6px] px-2 py-1 hover:bg-hover disabled:text-quaternary" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>
            {t(locale, 'next')}
          </button>
        </span>
      </div>
    </div>
  );
}
