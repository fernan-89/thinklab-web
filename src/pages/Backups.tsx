import { useState } from 'react';
import type { Page } from '../api/client';
import { backupApi } from '../api/services';
import { POLICY_STATUSES, PROTECTIONS, type AuditEntry, type BackupPolicy, type BackupRun, type Protection } from '../api/types';
import { useSession } from '../auth/session';
import { AuditTrail, DetailPanel, DetailTable, PauseOrResume, type DetailProps } from '../components/Detail';
import { StatusBadge } from '../components/Feedback';
import { filled, FormCard, optionalNumber, TextField, type CreateProps } from '../components/Form';
import { allOf, RegisterPage } from '../components/RegisterPage';
import { when } from '../format';
import { useI18n } from '../i18n';
import { useAction } from '../useAction';
import { useAsync } from '../useAsync';

export function BackupsPage() {
  const { t, locale, status } = useI18n();
  const { api } = useSession();
  const backups = backupApi(api);
  return (
    <RegisterPage
      title={t('nav.backups')}
      intro={t('backups.intro')}
      summary={{
        load: () => backups.list({}),
        tiles: (all) => {
          const count = (protection: Protection) => all?.filter((policy) => policy.protection === protection).length;
          return [
            [t('backups.protected'), count('OK')], [t('backups.noBackupYet'), count('NEVER')],
            [t('backups.pastRpo'), count('RPO_BREACHED')], [t('ops.paused'), count('PAUSED')], [t('common.total'), all?.length],
          ];
        },
      }}
      load={(filter: Parameters<typeof backups.list>[0]) => allOf(backups.list(filter))}
      filters={[
        { name: 'protection', label: t('backups.protection'), any: t('backups.anyProtection'), options: PROTECTIONS, text: status },
        { name: 'status', label: t('common.status'), any: t('ops.activePaused'), options: POLICY_STATUSES, text: status },
      ]}
      table={t('ops.policies')}
      empty={t('ops.noPolicies')}
      columns={[
        { head: t('ops.policy'), cell: (policy) => policy.name },
        { head: t('backups.protection'), cell: (policy) => <StatusBadge status={policy.protection} /> },
        { head: t('backups.lastBackup'), cell: (policy) => when(policy.lastSuccessAt, locale) ?? <span className="muted">{t('ops.noneYet')}</span> },
        { head: t('backups.protectedUntil'), cell: (policy) => when(policy.protectedUntil, locale) ?? <span className="muted">-</span> },
        { head: t('ops.restoreTest'), cell: (policy) => <StatusBadge status={policy.restoreTest} /> },
        { head: t('common.status'), cell: (policy) => <StatusBadge status={policy.status} /> },
      ]}
      create={{ label: t('ops.newPolicy'), form: (props) => <NewPolicyForm {...props} /> }}
      detail={(props) => <PolicyDetail key={props.id} {...props} />}
    />
  );
}

function NewPolicyForm({ onCreated, onCancel }: CreateProps<BackupPolicy>) {
  const { t } = useI18n();
  const { api } = useSession();
  const [name, setName] = useState('');
  const [assetId, setAssetId] = useState('');
  const [frequency, setFrequency] = useState('24');
  const [rpo, setRpo] = useState('48');
  const [rto, setRto] = useState('120');
  const [retention, setRetention] = useState('30');
  const [restoreEvery, setRestoreEvery] = useState('');

  const create = async () => onCreated(await backupApi(api).create({
    name: name.trim(), assetId: assetId.trim(), frequencyHours: Number(frequency), rpoHours: Number(rpo), rtoMinutes: Number(rto),
    retentionDays: Number(retention), restoreTestEveryDays: optionalNumber(restoreEvery),
  }));

  return (
    <FormCard label={t('ops.newPolicy')} submitLabel={t('ops.createPolicy')} ready={filled(name, assetId, frequency, rpo, rto, retention)} onSubmit={create} onCancel={onCancel}>
      <TextField label={t('common.name')} value={name} onChange={setName} maxLength={80} />
      <TextField label={t('backups.assetInput')} value={assetId} onChange={setAssetId} />
      <TextField label={t('backups.everyInput')} value={frequency} onChange={setFrequency} inputMode="numeric" />
      <TextField label={t('backups.rpoInput')} value={rpo} onChange={setRpo} inputMode="numeric" />
      <TextField label={t('ops.longestRecovery')} value={rto} onChange={setRto} inputMode="numeric" />
      <TextField label={t('backups.keepInput')} value={retention} onChange={setRetention} inputMode="numeric" />
      <TextField label={t('backups.proveInput')} value={restoreEvery} onChange={setRestoreEvery} inputMode="numeric" />
    </FormCard>
  );
}

function PolicyDetail({ id, onClose, onChanged }: DetailProps) {
  const { t, locale, enumValue, status: statusLabel } = useI18n();
  const { api } = useSession();
  const backups = backupApi(api);
  const detail = useAsync<{ policy: BackupPolicy; runs: Page<BackupRun>; trail: AuditEntry[] }>(async () => {
    const [policy, runs, trail] = await Promise.all([backups.retrieve(id), backups.runs({ policyId: id }), backups.auditLog(id)]);
    return { policy, runs, trail };
  }, [id]);
  const { run, busy, error } = useAction(() => { detail.reload(); onChanged(); });
  const policy = detail.data?.policy;

  return (
    <DetailPanel label={t('ops.policyDetail')} title={policy?.name ?? t('ops.policy')} error={error ?? detail.error} onClose={onClose}>
      {policy && (
        <>
          <p><StatusBadge status={policy.protection} /> <StatusBadge status={policy.status} /></p>
          <dl>
            <dt>{t('ops.promise')}</dt><dd>{t('backups.promise', { frequency: policy.frequencyHours, rpo: policy.rpoHours, rto: policy.rtoMinutes, days: policy.retentionDays })}</dd>
            <dt>{t('ops.asset')}</dt><dd><code>{policy.assetId}</code></dd>
            {policy.restoreTestEveryDays && <><dt>{t('ops.restoreTest')}</dt><dd>{t('backups.restoreEvery', { days: policy.restoreTestEveryDays })}: <StatusBadge status={policy.restoreTest} />{policy.restoreTestDueAt ? ` ${t('backups.due', { when: when(policy.restoreTestDueAt, locale) ?? '' })}` : ''}</dd></>}
            {policy.lastRestoreMinutes !== undefined && <><dt>{t('backups.lastRestoreTook')}</dt><dd>{t(policy.rtoMet ? 'ops.minutesWithin' : 'ops.minutesOver', { minutes: policy.lastRestoreMinutes })}</dd></>}
            {policy.lastRunAt && <><dt>{t('backups.lastRun')}</dt><dd>{when(policy.lastRunAt, locale)}</dd></>}
          </dl>
          <div className="actions" aria-label={t('itsm.actions')}>
            <PauseOrResume status={policy.status} busy={busy} onControl={(step) => void run(() => backups.control(id, step))} />
          </div>
          <DetailTable title={t('backups.recentRuns')} page={detail.data?.runs} empty={t('backups.noRuns')} columns={[
            { head: t('ops.started'), cell: (entry) => when(entry.startedAt, locale) },
            { head: t('ops.kind'), cell: (entry) => entry.kind === 'BACKUP' ? t('backups.kindBackup') : t('backups.kindRestoreTest') },
            { head: t('ops.result'), cell: (entry) => entry.outcome === 'SUCCEEDED' ? statusLabel('succeeded') : <span className="field-error">{entry.failureReason ? enumValue(entry.failureReason) : ''}</span> },
            { head: t('backups.took'), cell: (entry) => t('common.minutes', { count: entry.durationMinutes }) },
            { head: t('ops.by'), cell: (entry) => entry.reportedBy },
          ]} />
          <AuditTrail entries={detail.data?.trail} />
        </>
      )}
    </DetailPanel>
  );
}
