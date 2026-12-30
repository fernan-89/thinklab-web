import { useState } from 'react';
import { ledgerApi } from '../api/services';
import type { ChainIntegrity } from '../api/types';
import { useSession } from '../auth/session';
import { ProblemBanner } from '../components/Feedback';
import { byId, ItemTable } from '../components/ItemTable';
import { Shown } from '../components/Shown';
import { when } from '../format';
import { useI18n } from '../i18n';
import { short } from '../ids';
import { useAction } from '../useAction';
import { useList } from '../useList';

export function AuditPage() {
  const { t, locale } = useI18n();
  const { api } = useSession();
  const ledger = ledgerApi(api);
  const [actor, setActor] = useState('');
  const [resourceType, setResourceType] = useState('');
  const [applied, setApplied] = useState({ actor: '', resourceType: '' });
  const [verdict, setVerdict] = useState<ChainIntegrity>();

  const list = useList(
    () => ledger.list({ actor: applied.actor.trim() || undefined, resourceType: applied.resourceType.trim() || undefined }),
    [applied],
  );

  const { run, busy: verifying, error: verifyError } = useAction();
  const brokenAt = verdict && !verdict.valid ? list.data?.find((entry) => entry.sequence === verdict.firstBrokenSequence)?.id : undefined;

  return (
    <section>
      <h1>{t('nav.audit')}</h1>
      <p className="muted">{t('audit.intro')}</p>

      <div className="filters">
        <form
          className="filters"
          onSubmit={(e) => {
            e.preventDefault();
            setApplied({ actor, resourceType });
          }}
        >
          <input aria-label={t('audit.actor')} placeholder={t('audit.actor')} value={actor} onChange={(e) => setActor(e.target.value)} />
          <input aria-label={t('audit.resourceType')} placeholder={t('audit.resourceTypePlaceholder')} value={resourceType} onChange={(e) => setResourceType(e.target.value)} />
          <button type="submit">{t('audit.filter')}</button>
        </form>
        <button type="button" className="primary" disabled={verifying} onClick={() => void run(async () => setVerdict(await ledger.verify()))}>
          {verifying ? t('audit.verifying') : t('audit.verify')}
        </button>
        <Shown list={list} text="audit.shownNewest" />
      </div>

      <ProblemBanner error={verifyError ?? list.error} />
      {verdict && <Verdict verdict={verdict} />}

      <ItemTable label={t('nav.audit')} items={list.data} empty={t('audit.none')} loading={list.loading} rowKey={byId} openId={brokenAt} columns={[
        { head: '#', cell: (entry) => entry.sequence },
        { head: t('audit.col.when'), cell: (entry) => when(entry.occurredAt, locale) },
        { head: t('audit.actor'), cell: (entry) => entry.actor },
        { head: t('audit.col.action'), cell: (entry) => <code>{entry.action}</code> },
        { head: t('audit.col.resource'), cell: (entry) => <>{entry.resourceType}{entry.resourceId ? <> <code title={entry.resourceId}>{short(entry.resourceId)}</code></> : null}</> },
        { head: t('audit.col.detail'), cell: (entry) => entry.detail },
      ]} />
    </section>
  );
}

function Verdict({ verdict }: { verdict: ChainIntegrity }) {
  const { t } = useI18n();
  if (verdict.valid) {
    return (
      <div className="banner banner-ok" role="status">
        <strong>{t('audit.intact')}</strong> {t(verdict.entriesChecked === 1 ? 'audit.checkedOne' : 'audit.checkedMany', { count: verdict.entriesChecked })}
        {verdict.headHash && <> {t('audit.head')} <code title={verdict.headHash}>{verdict.headHash.slice(0, 16)}</code>.</>}
        {verdict.anchorsVerified > 0 && <> {t(verdict.anchorsVerified === 1 ? 'audit.anchorsOne' : 'audit.anchorsMany', { count: verdict.anchorsVerified })}</>}
      </div>
    );
  }
  return (
    <div className="banner banner-error" role="alert">
      <strong>{t('audit.broken', { sequence: verdict.firstBrokenSequence ?? '' })}</strong>
      <p>{verdict.reason}</p>
      <p>{t('audit.trustworthy', { sequence: verdict.headSequence ?? '' })}</p>
    </div>
  );
}
