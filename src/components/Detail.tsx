import type { ReactNode } from 'react';
import type { Page } from '../api/client';
import type { AuditEntry } from '../api/types';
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

/** The panel with one item: its name, the way to close it and what went wrong, above whatever the screen shows of it. */
export function DetailPanel({ label, title, error, onClose, children }: { label: string; title: ReactNode; error?: Error; onClose: () => void; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <aside className="detail" aria-label={label}>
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
export function AuditTrail({ entries }: { entries: readonly AuditEntry[] | undefined }) {
  const { t, locale } = useI18n();
  return (
    <>
      <h3>{t('itsm.history')}</h3>
      <ol className="audit">
        {entries?.map((entry) => (
          <li key={`${entry.occurredAt}-${entry.action}`}>
            <strong>{entry.action}</strong> {t('common.by', { executor: entry.executor })}
            <div className="muted small">{new Date(entry.occurredAt).toLocaleString(locale)}{entry.detail ? ` - ${entry.detail}` : ''}</div>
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
