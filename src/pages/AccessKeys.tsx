import { useState } from 'react';
import { accessKeyApi } from '../api/services';
import type { AccessKey, AccessKeyStatus, CreatedAccessKey } from '../api/types';
import { useSession } from '../auth/session';
import { Empty, ProblemBanner } from '../components/Feedback';
import { filled, FormCard, TextField, type CreateProps } from '../components/Form';
import { LoadMore, Shown } from '../components/Shown';
import { when } from '../format';
import { useI18n } from '../i18n';
import type { MessageKey } from '../i18n/en';
import { useAction } from '../useAction';
import { useList } from '../useList';

const STATES: Record<AccessKeyStatus, MessageKey> = { ACTIVE: 'keys.active', EXPIRED: 'keys.expired', REVOKED: 'keys.revoked' };

/** The keys with which AI assistants read the platform for the person who is signed in (thinklab MCP server, its ADR-001). */
export function AccessKeysPage() {
  const { t } = useI18n();
  const { api } = useSession();
  const keys = accessKeyApi(api);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<CreatedAccessKey>();
  const list = useList((part) => keys.list(part), []);

  return (
    <section>
      <div className="page-head">
        <h1>{t('keys.title')}</h1>
        <button type="button" className="primary" disabled={creating || created !== undefined} onClick={() => setCreating(true)}>{t('keys.new')}</button>
      </div>
      <p className="muted">{t('keys.intro')}</p>
      {creating && <NewKeyForm onCancel={() => setCreating(false)} onCreated={(key) => { setCreating(false); setCreated(key); list.reload(); }} />}
      {created && <CreatedKey created={created} onDone={() => setCreated(undefined)} />}
      <div className="filters"><Shown list={list} /></div>
      <ProblemBanner error={list.error} />
      {list.data?.length === 0 && !list.loading && <Empty>{t('keys.none')}</Empty>}
      <ul className="cards" aria-label={t('keys.table')}>
        {list.data?.map((key) => <KeyCard key={key.id} accessKey={key} onChanged={list.reload} />)}
      </ul>
      <LoadMore list={list} />
    </section>
  );
}

function NewKeyForm({ onCreated, onCancel }: CreateProps<CreatedAccessKey>) {
  const { t } = useI18n();
  const { api } = useSession();
  const [name, setName] = useState('');
  return (
    <FormCard label={t('keys.new')} submitLabel={t('keys.create')} ready={filled(name)} onSubmit={async () => onCreated(await accessKeyApi(api).create(name.trim()))} onCancel={onCancel}>
      <TextField label={t('keys.nameInput')} value={name} onChange={setName} maxLength={80} />
    </FormCard>
  );
}

/** The only time a key is shown. It stays only in the memory of this page: the platform keeps no copy that could be read again. */
function CreatedKey({ created, onDone }: { created: CreatedAccessKey; onDone: () => void }) {
  const { t, locale } = useI18n();
  const address = `${window.location.origin}/api/platform-mcp/v1/mcp`;
  return (
    <div className="card" role="region" aria-label={t('keys.yours')}>
      <h2>{t('keys.yours')}</h2>
      <p><strong>{t('keys.onlyNow')}</strong> {t('keys.lasts', { when: when(created.expiresAt, locale) ?? '' })}</p>
      <Copyable label={t('keys.key')} text={created.accessKey} />
      <Copyable label={t('keys.address')} text={address} />
      <Copyable label={t('keys.claudeCode')} text={`claude mcp add --transport http thinklab ${address} --header "Authorization: Bearer ${created.accessKey}"`} />
      <div className="actions"><button type="button" onClick={onDone}>{t('keys.done')}</button></div>
    </div>
  );
}

/** A text to take somewhere else. A browser only lets a page copy over https or on the machine itself: elsewhere there is no button, and the text can be selected. */
function Copyable({ label, text }: { label: string; text: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const copy = () => void navigator.clipboard.writeText(text).then(() => setCopied(true), () => setCopied(false));
  return (
    <div className="copyable">
      <span className="muted small">{label}</span>
      <code>{text}</code>
      {navigator.clipboard && <button type="button" aria-label={t('keys.copyThe', { what: label })} onClick={copy}>{copied ? t('keys.copied') : t('keys.copy')}</button>}
    </div>
  );
}

/** A key and what can be done with it. A card and not a row of a table: on a phone the end of a row is out of sight, and there was the only button. */
function KeyCard({ accessKey, onChanged }: { accessKey: AccessKey; onChanged: () => void }) {
  const { t, locale } = useI18n();
  return (
    <li className="card">
      <div className="card-head"><h2>{accessKey.name}</h2><span>{t(STATES[accessKey.status])}</span></div>
      <dl className="inline">
        <div><dt>{t('keys.createdAt')}</dt><dd>{when(accessKey.createdAt, locale)}</dd></div>
        <div><dt>{t('keys.expiresAt')}</dt><dd>{when(accessKey.expiresAt, locale)}</dd></div>
      </dl>
      {accessKey.status === 'ACTIVE' && <CancelKey accessKey={accessKey} onChanged={onChanged} />}
    </li>
  );
}

/** Asks once more, because a cancelled key does not come back. */
function CancelKey({ accessKey, onChanged }: { accessKey: AccessKey; onChanged: () => void }) {
  const { t } = useI18n();
  const { api } = useSession();
  const [asking, setAsking] = useState(false);
  const { run, busy, error } = useAction(onChanged);
  if (!asking) return <div className="actions"><button type="button" aria-label={t('keys.cancelThe', { name: accessKey.name })} onClick={() => setAsking(true)}>{t('keys.cancel')}</button></div>;
  return (
    <>
      <div className="actions">
        <span>{t('keys.sure')}</span>
        <button type="button" disabled={busy} onClick={() => void run(() => accessKeyApi(api).cancel(accessKey.id))}>{t('keys.yes')}</button>
        <button type="button" disabled={busy} onClick={() => setAsking(false)}>{t('keys.no')}</button>
      </div>
      <ProblemBanner error={error} />
    </>
  );
}
