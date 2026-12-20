import clsx from 'clsx';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { type ReactNode, useMemo, useState } from 'react';

export type SortOrder = 'ascend' | 'descend';

export interface Column<T> {
  key: string;
  title: ReactNode;
  render: (row: T) => ReactNode;
  sorter?: (a: T, b: T) => number;
  defaultSortOrder?: SortOrder;
}

/** Cycles like antd: ascend -> descend -> unsorted. */
function nextOrder(order: SortOrder | null): SortOrder | null {
  if (order === null) return 'ascend';
  if (order === 'ascend') return 'descend';
  return null;
}

export function Table<T>({
  columns,
  data,
  rowKey,
  size = 'middle',
}: {
  columns: Column<T>[];
  data: T[];
  rowKey: (row: T) => string;
  size?: 'small' | 'middle';
}) {
  const initial = columns.find((c) => c.defaultSortOrder);
  const [sort, setSort] = useState<{ key: string; order: SortOrder | null }>({
    key: initial?.key ?? '',
    order: initial?.defaultSortOrder ?? null,
  });

  const rows = useMemo(() => {
    const sorter = columns.find((c) => c.key === sort.key)?.sorter;
    if (!sorter || !sort.order) return data;
    const sorted = [...data].sort(sorter);
    return sort.order === 'descend' ? sorted.reverse() : sorted;
  }, [columns, data, sort]);

  const cellPadding = size === 'small' ? 'px-2 py-2' : 'p-4';

  return (
    <div className="overflow-x-auto rounded-lg bg-white">
      <table className="w-full border-collapse text-left text-sm text-black/88">
        <thead>
          <tr>
            {columns.map((col) => {
              const active = col.sorter && sort.key === col.key && sort.order;
              const label = col.sorter ? (
                <button
                  type="button"
                  className="flex w-full cursor-pointer items-center justify-between gap-1 text-left font-semibold"
                  onClick={() =>
                    setSort((s) => ({ key: col.key, order: nextOrder(s.key === col.key ? s.order : null) }))
                  }
                >
                  {col.title}
                  <span className="flex flex-col text-black/30" aria-hidden>
                    <ChevronUp
                      className={clsx('-mb-1 size-3', active && sort.order === 'ascend' && 'text-[#1677ff]')}
                      strokeWidth={3}
                    />
                    <ChevronDown
                      className={clsx('size-3', active && sort.order === 'descend' && 'text-[#1677ff]')}
                      strokeWidth={3}
                    />
                  </span>
                </button>
              ) : (
                col.title
              );
              return (
                <th
                  key={col.key}
                  aria-sort={active ? (sort.order === 'ascend' ? 'ascending' : 'descending') : undefined}
                  className={clsx(
                    'border-b border-[#f0f0f0] font-semibold first:rounded-tl-lg last:rounded-tr-lg',
                    cellPadding,
                    active ? 'bg-[#f0f0f0]' : 'bg-[#fafafa]',
                  )}
                >
                  {label}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className="hover:bg-[#fafafa]">
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={clsx(
                    'border-b border-[#f0f0f0]',
                    cellPadding,
                    col.sorter && sort.key === col.key && sort.order && 'bg-[#fafafa]',
                  )}
                >
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
