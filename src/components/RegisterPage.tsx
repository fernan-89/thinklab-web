import { useState, type ReactNode } from 'react';
import type { Page } from '../api/client';
import { useI18n } from '../i18n';
import { useAsync } from '../useAsync';
import { useList } from '../useList';
import { useSelectedItem } from '../useSelectedItem';
import type { DetailProps } from './Detail';
import { ProblemBanner } from './Feedback';
import type { CreateProps } from './Form';
import { byId, ItemTable, type Column } from './ItemTable';
import { Shown } from './Shown';

/** One number of the summary: its name, and undefined while it is not known. */
export type Tile = readonly [label: string, value: number | undefined];

export function Tiles({ tiles }: { tiles: readonly Tile[] }) {
  const { t } = useI18n();
  return (
    <div className="tiles" aria-label={t('ops.summary')}>
      {tiles.map(([label, value]) => <div key={label} className="tile"><span className="n">{value ?? '-'}</span><span className="l">{label}</span></div>)}
    </div>
  );
}

/** A list that narrows another one. Its first option, with the text of `any`, narrows nothing. */
export function SelectFilter<T extends string>({ label, any, options, text = String, value, onChange }: {
  label: string; any: string; options: readonly T[]; text?: (value: T) => string; value: T | undefined; onChange: (value: T | undefined) => void;
}) {
  return (
    <select aria-label={label} value={value ?? ''} onChange={(event) => onChange((event.target.value || undefined) as T | undefined)}>
      <option value="">{any}</option>
      {options.map((option) => <option key={option} value={option}>{text(option)}</option>)}
    </select>
  );
}

/** What a list can be narrowed by: a filter for some of the values that the service takes. */
type FilterOf<F> = { [K in keyof F & string]: { name: K; label: string; any: string; options: readonly (NonNullable<F[K]> & string)[]; text?: (value: NonNullable<F[K]> & string) => string } }[keyof F & string];

/** A whole list, for the registries that answer all of it at once. */
export const allOf = async <T,>(items: Promise<T[]>): Promise<Page<T>> => ({ items: await items, more: false });

export interface RegisterProps<T extends { id: string }, F extends object, S> {
  title: string;
  intro: string;
  /** The numbers above the list: how to read them, and what they are. They do not follow the filters. */
  summary: { load: () => Promise<S>; tiles: (summary: S | undefined) => readonly Tile[] };
  filters: readonly FilterOf<F>[];
  load: (filter: F) => Promise<Page<T>>;
  /** The name of the table, and what it says with nothing in it. */
  table: string;
  empty: string;
  /** The first column opens the item. */
  columns: readonly Column<T>[];
  /** Left out where nobody makes items by hand. `disabled` while there is something to do first. */
  create?: { label: string; form: (props: CreateProps<T>) => ReactNode; disabled?: boolean };
  detail: (props: DetailProps) => ReactNode;
  /** For a screen with more than its list: other buttons beside the one that creates, what goes above the filters, and what goes below the list. */
  actions?: ReactNode;
  aboveList?: ReactNode;
  children?: ReactNode;
}

/**
 * The screen of a registry: some numbers, a list with its filters, the item that is open beside it, and the form that makes a new one.
 * A registry says what is its own (the numbers, the filters, the columns, the form, the detail); how they work together is here, once.
 */
export function RegisterPage<T extends { id: string }, F extends object, S>({ title, intro, summary, filters, load, table, empty, columns, create, detail, actions, aboveList, children }: RegisterProps<T, F, S>) {
  const [filter, setFilter] = useState<Partial<F>>({});
  const [openId, setOpenId] = useSelectedItem();
  const [creating, setCreating] = useState(false);

  const numbers = useAsync(summary.load, []);
  const list = useList(() => load(filter as F), [JSON.stringify(filter)]);
  const reload = () => { list.reload(); numbers.reload(); };

  const createButton = create && <button type="button" className="primary" onClick={() => setCreating(true)} disabled={creating || create.disabled}>{create.label}</button>;

  return (
    <section>
      <div className="page-head">
        <h1>{title}</h1>
        {actions ? <div className="actions">{actions}{createButton}</div> : createButton}
      </div>
      <p className="muted">{intro}</p>
      <Tiles tiles={summary.tiles(numbers.data)} />
      <ProblemBanner error={numbers.error} />
      {creating && create?.form({
        onCancel: () => setCreating(false),
        onCreated: (item) => { setCreating(false); setOpenId(item.id); reload(); },
      })}
      {aboveList}
      <div className="filters">
        {filters.map(({ name, ...choice }) => (
          <SelectFilter key={name} {...choice} value={filter[name] as (typeof choice.options)[number] | undefined} onChange={(value) => setFilter((now) => ({ ...now, [name]: value }))} />
        ))}
        <Shown list={list} />
      </div>
      <ProblemBanner error={list.error} />
      <div className="split">
        <ItemTable label={table} items={list.data} columns={columns} empty={empty} loading={list.loading} rowKey={byId} openId={openId} onOpen={setOpenId} />
        {openId && detail({ id: openId, onClose: () => setOpenId(undefined), onChanged: reload })}
      </div>
      {children}
    </section>
  );
}
