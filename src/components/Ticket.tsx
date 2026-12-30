import { useState, type FormEvent, type ReactNode } from 'react';
import { when } from '../format';
import { useI18n } from '../i18n';
import { isId, short } from '../ids';
import { Empty } from './Feedback';
import { CheckField, filled, TextArea, TextField } from './Form';

/** Ids, or that there is none. */
export function Ids({ ids }: { ids: readonly string[] }) {
  const { t } = useI18n();
  return ids.length === 0 ? <>{t('itsm.none')}</> : <>{ids.map((id) => <code key={id}>{short(id)} </code>)}</>;
}

/** Who a ticket is assigned to, in a list. */
export function Assignee({ id }: { id: string | undefined }) {
  const { t } = useI18n();
  return id ? <code>{short(id)}</code> : <span className="muted">{t('itsm.unassigned')}</span>;
}

/** What an action asks before it is done, inside a detail: its fields, the button that does it and the one that gives up. */
export function StepForm({ label, submitLabel, ready, busy, onSubmit, onCancel, children }: {
  label: string; submitLabel?: string; ready: boolean; busy: boolean; onSubmit: () => void; onCancel: () => void; children: ReactNode;
}) {
  const { t } = useI18n();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (ready && !busy) onSubmit();
  };
  return (
    <form className="form" aria-label={label} onSubmit={submit}>
      {children}
      <div className="actions">
        <button type="submit" className="primary" disabled={!ready || busy}>{submitLabel ?? t('itsm.apply')}</button>
        <button type="button" onClick={onCancel}>{t('itsm.neverMind')}</button>
      </div>
    </form>
  );
}

/** Gives a ticket to a person. `onAssign` says whether it was done; what was typed stays when it was not. */
export function AssignForm({ busy, onAssign }: { busy: boolean; onAssign: (userId: string) => Promise<boolean> }) {
  const { t } = useI18n();
  const [assignee, setAssignee] = useState('');
  const userId = assignee.trim();
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (isId(userId) && (await onAssign(userId))) setAssignee('');
  };
  return (
    <form className="form" aria-label={t('itsm.assign')} onSubmit={(event) => void submit(event)}>
      <TextField label={t('itsm.assigneeUserId')} value={assignee} onChange={setAssignee} />
      <button type="submit" disabled={!isId(userId) || busy}>{t('itsm.assign')}</button>
    </form>
  );
}

interface Comment { commentId: string; author: string; text: string; createdAt: string; internal?: boolean }

/** What was said about a ticket and, while it takes comments, the form to say more. With `internalToo`, a comment can be only for the staff. */
export function Comments({ comments, open, busy, internalToo = false, onComment }: {
  comments: readonly Comment[]; open: boolean; busy: boolean; internalToo?: boolean; onComment: (text: string, internal: boolean) => Promise<boolean>;
}) {
  const { t, locale } = useI18n();
  const [text, setText] = useState('');
  const [internal, setInternal] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (filled(text) && (await onComment(text.trim(), internal))) setText('');
  };
  return (
    <>
      <h3>{t('itsm.comments')}</h3>
      {comments.length === 0 ? <Empty>{t('itsm.noComments')}</Empty> : (
        <ul>
          {comments.map((entry) => (
            <li key={entry.commentId}>
              {entry.internal && <span className="badge badge-on_hold">{t('itsm.internal')}</span>} {entry.text}
              <div className="muted small">{short(entry.author)} - {when(entry.createdAt, locale)}</div>
            </li>
          ))}
        </ul>
      )}
      {open && (
        <form className="form" aria-label={t('itsm.addComment')} onSubmit={(event) => void submit(event)}>
          <TextArea label={t('itsm.commentNoPersonal')} value={text} onChange={setText} maxLength={4000} />
          {internalToo && <CheckField label={t('itsm.internalNote')} checked={internal} onChange={setInternal} />}
          <button type="submit" disabled={!filled(text) || busy}>{t('itsm.addComment')}</button>
        </form>
      )}
    </>
  );
}
