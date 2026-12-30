import type { FormEvent, InputHTMLAttributes, ReactNode } from 'react';
import { useI18n } from '../i18n';
import { useAction } from '../useAction';
import { ProblemBanner } from './Feedback';

/** What a screen gives to the form that makes a new item. */
export interface CreateProps<T> {
  onCreated: (item: T) => void;
  onCancel: () => void;
}

/** Whether every one of these inputs has something in it. */
export const filled = (...values: string[]) => values.every((value) => value.trim() !== '');

/** The number in an input that may be left empty. */
export const optionalNumber = (value: string): number | undefined => (filled(value) ? Number(value) : undefined);

/** A form on a card: its fields, why it was refused, and the buttons to send it or to give up. It sends nothing until `ready`. */
export function FormCard({ label, title = label, submitLabel, busyLabel, ready, onSubmit, onCancel, inDetail = false, children }: {
  label: string; title?: string; submitLabel: string; busyLabel?: string; ready: boolean; onSubmit: () => Promise<unknown>; onCancel: () => void;
  /** A form inside a detail has a smaller heading. */
  inDetail?: boolean; children: ReactNode;
}) {
  const { t } = useI18n();
  const { run, busy, error } = useAction();
  const Heading = inDetail ? 'h3' : 'h2';

  function submit(event: FormEvent) {
    event.preventDefault();
    if (ready) void run(onSubmit);
  }

  return (
    <form className="card form" aria-label={label} onSubmit={submit}>
      <Heading>{title}</Heading>
      {children}
      <ProblemBanner error={error} />
      <div className="actions">
        <button type="submit" className="primary" disabled={!ready || busy}>{busy ? busyLabel ?? t('common.saving') : submitLabel}</button>
        <button type="button" onClick={onCancel}>{t('common.cancel')}</button>
      </div>
    </form>
  );
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>;

export function TextField({ label, value, onChange, ...input }: InputProps & { label: ReactNode; value: string; onChange: (value: string) => void }) {
  return <label>{label}<input {...input} value={value} onChange={(event) => onChange(event.target.value)} /></label>;
}

/** A choice from a fixed list. With `none`, choosing nothing is a choice too, and this is its text. */
export function SelectField<T extends string>({ label, value, onChange, options, text = String, none }: {
  label: ReactNode; value: T | ''; onChange: (value: T) => void; options: readonly T[]; text?: (value: T) => string; none?: string;
}) {
  return (
    <label>{label}
      <select value={value} onChange={(event) => onChange(event.target.value as T)}>
        {none !== undefined && <option value="">{none}</option>}
        {options.map((option) => <option key={option} value={option}>{text(option)}</option>)}
      </select>
    </label>
  );
}
