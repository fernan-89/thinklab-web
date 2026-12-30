import { useEffect, useRef, type ReactNode } from 'react';
import type { Page } from '../api/client';
import type { AuditEntry } from '../api/types';
import { when } from '../format';
import { useI18n } from '../i18n';
import { ProblemBanner } from './Feedback';
import { byId, ItemTable, type Column } from './ItemTable';
import { AndMore } from './Shown';

/** What a screen gives to the detail of the item it has open. */
export interface DetailProps {
  id: string;
  onClose: () => void;
  /** Something changed: the list and the numbers above it are read again. */
  onChanged: () => void;
}

/** Below this width the detail lies over the list (styles.css has the same number). */
const OVER_THE_LIST = '(max-width: 1099.98px)';

/**
 * While the detail lies over the list the keyboard and the screen reader go with it: it takes the focus when it opens, Escape closes it, and the focus returns to what opened it.
 * Beside the list nothing moves, so that a list can be walked with the details changing next to it.
 */
function useOverTheList(onClose: () => void) {
  const panel = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    if (!window.matchMedia?.(OVER_THE_LIST).matches) return undefined;
    const opener = document.activeElement;
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close.current(); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      // Unless the reader has already gone elsewhere, to the next item for one.
      if (document.activeElement === document.body && opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);
  return panel;
}

/** The panel with one item: its name, the way to close it and what went wrong, above whatever the screen shows of it. */
export function DetailPanel({ label, title, error, onClose, children }: { label: string; title: ReactNode; error?: Error; onClose: () => void; children: ReactNode }) {
  const { t } = useI18n();
  const panel = useOverTheList(onClose);
  return (
    <aside ref={panel} className="detail" aria-label={label} tabIndex={-1}>
      <div className="detail-head">
        <h2>{title}</h2>
        <button type="button" className="link" onClick={onClose}>{t('common.close')}</button>
      </div>
      <ProblemBanner error={error} />
      {children}
    </aside>
  );
}

/** Something an item has many of (samples, runs, addresses): a title, the first ones, and that there are more when there are. */
export function DetailTable<T extends { id: string }>({ title, page, columns, empty, children }: {
  title: string; page: Page<T> | undefined; columns: readonly Column<T>[]; empty: string;
  /** What goes between the title and the table: a note, a filter. */
  children?: ReactNode;
}) {
  return (
    <>
      <h3>{title}</h3>
      {children}
      <ItemTable label={title} items={page?.items} columns={columns} empty={empty} rowKey={byId} />
      <AndMore page={page} />
    </>
  );
}

/** Who did what to an item, and when. */
export function AuditTrail<T extends Pick<AuditEntry, 'occurredAt' | 'action' | 'executor' | 'detail'>>({ entries, title, more }: {
  entries: readonly T[] | undefined; title?: string;
  /** What else an entry says, right after who did it. */
  more?: (entry: T) => ReactNode;
}) {
  const { t, locale } = useI18n();
  return (
    <>
      <h3>{title ?? t('itsm.history')}</h3>
      <ol className="audit">
        {entries?.map((entry, index) => (
          <li key={`${entry.occurredAt}-${entry.action}-${index}`}>
            <strong>{entry.action}</strong> {t('common.by', { executor: entry.executor })}{more?.(entry)}
            <div className="muted small">{when(entry.occurredAt, locale)}{entry.detail ? ` - ${entry.detail}` : ''}</div>
          </li>
        ))}
      </ol>
    </>
  );
}

/** The button that pauses what is active, or resumes what is paused. */
export function PauseOrResume({ status, busy, onControl }: { status: string; busy: boolean; onControl: (step: 'pause' | 'resume') => void }) {
  const { t } = useI18n();
  const step = status === 'ACTIVE' ? 'pause' : 'resume';
  return <button type="button" disabled={busy} onClick={() => onControl(step)}>{t(`ops.${step}`)}</button>;
}
