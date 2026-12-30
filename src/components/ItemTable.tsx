import type { ReactNode } from 'react';
import { Empty } from './Feedback';

export interface Column<T> {
  /** Left out for a column of buttons. */
  head?: string;
  cell: (item: T) => ReactNode;
  className?: string;
  /** In the first column of a list that opens its items: what follows the name and is not part of what is pressed. */
  aside?: (item: T) => ReactNode;
}

/** A table with a row for each item. With `onOpen`, the first column is what opens it. An empty list shows the text of `empty` instead. */
export function ItemTable<T>({ label, items, columns, empty, loading = false, rowKey, openId, onOpen }: {
  label: string; items: readonly T[] | undefined; columns: readonly Column<T>[]; empty?: string; loading?: boolean;
  rowKey: (item: T) => string; openId?: string; onOpen?: (id: string) => void;
}) {
  if (empty !== undefined && items?.length === 0 && !loading) return <Empty>{empty}</Empty>;
  return (
    <table aria-label={label}>
      <thead><tr>{columns.map((column, index) => <th key={index}>{column.head}</th>)}</tr></thead>
      <tbody>
        {items?.map((item) => {
          const id = rowKey(item);
          return (
            <tr key={id} className={openId !== undefined && id === openId ? 'selected' : undefined}>
              {columns.map((column, index) => (
                <td key={index} className={column.className}>
                  {index === 0 && onOpen ? <button type="button" className="link" onClick={() => onOpen(id)}>{column.cell(item)}</button> : column.cell(item)}{column.aside && <> {column.aside(item)}</>}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** The key of a row for anything that has an id. */
export const byId = (item: { id: string }) => item.id;
