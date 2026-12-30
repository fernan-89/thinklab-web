import { useState } from 'react';
import type { Page } from '../api/client';
import { patchApi } from '../api/services';
import {
  FINDING_STATUSES, PATCH_COMPLIANCES, POLICY_STATUSES, WAIVER_REASONS,
  type FindingStatus, type PatchCompliance, type PatchFinding, type PatchPolicy, type WaiverReason, type AuditEntry,
} from '../api/types';
import { useSession } from '../auth/session';
import { AuditTrail, DetailPanel, DetailTable, PauseOrResume, type DetailProps } from '../components/Detail';
import { StatusBadge } from '../components/Feedback';
import { filled, FormCard, SelectField, TextField, type CreateProps } from '../components/Form';
import { allOf, RegisterPage } from '../components/RegisterPage';
import { SelectFilter } from '../components/SelectFilter';
import { when } from '../format';
import { useI18n } from '../i18n';
import { useAction } from '../useAction';
import { useAsync } from '../useAsync';

const DAY_MS = 24 * 3600 * 1000;

export function PatchesPage() {
  const { t, status } = useI18n();
  const { api } = useSession();
  const patches = patchApi(api);
  return (
    <RegisterPage
      title={t('nav.patches')}
      intro={t('patches.intro')}
      summary={{
        load: () => patches.list({}),
        tiles: (all) => {
          const count = (compliance: PatchCompliance) => all?.filter((policy) => policy.compliance === compliance).length;
          return [
            [t('patches.compliant'), count('COMPLIANT')], [t('patches.overdue'), count('OVERDUE')], [t('ops.paused'), count('PAUSED')],
            [t('common.total'), all?.length],
          ];
        },
      }}
      load={(filter: Parameters<typeof patches.list>[0]) => allOf(patches.list(filter))}
      filters={[
        { name: 'compliance', label: t('patches.compliance'), any: t('patches.anyCompliance'), options: PATCH_COMPLIANCES, text: status },
        { name: 'status', label: t('common.status'), any: t('ops.activePaused'), options: POLICY_STATUSES, text: status },
      ]}
      table={t('ops.policies')}
      empty={t('ops.noPolicies')}
      columns={[
        { head: t('ops.policy'), cell: (policy) => policy.name },
        { head: t('patches.compliance'), cell: (policy) => <StatusBadge status={policy.compliance} /> },
        { head: t('ops.open'), cell: (policy) => policy.openFindings },
        { head: t('patches.overdue'), cell: (policy) => policy.overdueFindings },
        { head: t('patches.waived'), cell: (policy) => policy.waivedFindings },
        { head: t('patches.days'), cell: (policy) => <>{policy.criticalDays}/{policy.highDays}/{policy.mediumDays}/{policy.lowDays}</> },
        { head: t('common.status'), cell: (policy) => <StatusBadge status={policy.status} /> },
      ]}
      create={{ label: t('ops.newPolicy'), form: (props) => <NewPolicyForm {...props} /> }}
      detail={(props) => <PolicyDetail key={props.id} {...props} />}
    />
  );
}

function NewPolicyForm({ onCreated, onCancel }: CreateProps<PatchPolicy>) {
  const { t } = useI18n();
  const { api } = useSession();
  const [name, setName] = useState('');
  const [assetId, setAssetId] = useState('');
  const [critical, setCritical] = useState('2');
  const [high, setHigh] = useState('7');
  const [medium, setMedium] = useState('30');
  const [low, setLow] = useState('90');

  const create = async () => onCreated(await patchApi(api).create({
    name: name.trim(), assetId: assetId.trim(), criticalDays: Number(critical), highDays: Number(high), mediumDays: Number(medium), lowDays: Number(low),
  }));

  return (
    <FormCard label={t('ops.newPolicy')} submitLabel={t('ops.createPolicy')} ready={filled(name, assetId, critical, high, medium, low)} onSubmit={create} onCancel={onCancel}>
      <TextField label={t('common.name')} value={name} onChange={setName} maxLength={80} />
      <TextField label={t('patches.assetInput')} value={assetId} onChange={setAssetId} />
      <TextField label={t('patches.criticalInput')} value={critical} onChange={setCritical} inputMode="numeric" />
      <TextField label={t('patches.highInput')} value={high} onChange={setHigh} inputMode="numeric" />
      <TextField label={t('patches.mediumInput')} value={medium} onChange={setMedium} inputMode="numeric" />
      <TextField label={t('patches.lowInput')} value={low} onChange={setLow} inputMode="numeric" />
    </FormCard>
  );
}

function PolicyDetail({ id, onClose, onChanged }: DetailProps) {
  const { t, locale, status: statusLabel, enumValue } = useI18n();
  const { api } = useSession();
  const patches = patchApi(api);
  const [statusFilter, setStatusFilter] = useState<FindingStatus>();
  const detail = useAsync<{ policy: PatchPolicy; findings: Page<PatchFinding>; trail: AuditEntry[] }>(async () => {
    const [policy, findings, trail] = await Promise.all([patches.retrieve(id), patches.findings({ policyId: id, status: statusFilter }), patches.auditLog(id)]);
    return { policy, findings, trail };
  }, [id, statusFilter]);
  const { run, busy, error } = useAction(() => { detail.reload(); onChanged(); });
  const [waiving, setWaiving] = useState<string>();
  const [reason, setReason] = useState<WaiverReason>('ACCEPTED_RISK');
  const [days, setDays] = useState('30');
  const policy = detail.data?.policy;

  return (
    <DetailPanel label={t('ops.policyDetail')} title={policy?.name ?? t('ops.policy')} error={error ?? detail.error} onClose={onClose}>
      {policy && (
        <>
          <p><StatusBadge status={policy.compliance} /> <StatusBadge status={policy.status} /></p>
          <dl>
            <dt>{t('ops.promise')}</dt><dd>{t('patches.promise', { critical: policy.criticalDays, high: policy.highDays, medium: policy.mediumDays, low: policy.lowDays })}</dd>
            <dt>{t('ops.asset')}</dt><dd><code>{policy.assetId}</code></dd>
            <dt>{t('ops.open')}</dt><dd>{t('patches.counts', { open: policy.openFindings, overdue: policy.overdueFindings, waived: policy.waivedFindings })}</dd>
            {policy.oldestOverdueDueAt && <><dt>{t('patches.oldestOverdue')}</dt><dd>{when(policy.oldestOverdueDueAt, locale)}</dd></>}
          </dl>
          <div className="actions" aria-label={t('itsm.actions')}>
            <PauseOrResume status={policy.status} busy={busy} onControl={(step) => void run(() => patches.control(id, step))} />
          </div>
          <DetailTable title={t('nav.patches')} page={detail.data?.findings} empty={t('patches.noPatches')} columns={[
            { head: t('patches.patch'), cell: (finding) => <code>{finding.patchRef}</code> },
            { head: t('patches.severity'), cell: (finding) => <StatusBadge status={finding.severity} /> },
            { head: t('patches.due'), cell: (finding) => <>{when(finding.dueAt, locale) ?? '-'}{finding.overdue && <span className="field-error"> {t('patches.overdueLower')}</span>}</> },
            { head: t('common.status'), cell: (finding) => (
              <>
                <StatusBadge status={finding.status} />
                {finding.status === 'WAIVED' && <div className="muted small">{finding.waiverReason ? enumValue(finding.waiverReason) : ''} {t('patches.until', { when: when(finding.waivedUntil, locale) ?? '' })}</div>}
              </>
            ) },
            { cell: (finding) => (
              <>
                {finding.status === 'PENDING' && <button type="button" className="link" disabled={busy} onClick={() => setWaiving(finding.id)}>{t('patches.waive')}</button>}
                {finding.status === 'WAIVED' && <button type="button" className="link" disabled={busy} onClick={() => void run(() => patches.unwaive(finding.id))}>{t('patches.withdraw')}</button>}
              </>
            ) },
          ]}>
            <div className="filters">
              <SelectFilter label={t('patches.patchStatus')} any={t('patches.anyStatus')} options={FINDING_STATUSES} text={statusLabel} value={statusFilter} onChange={setStatusFilter} />
            </div>
          </DetailTable>
          {waiving && (
            <form className="card form" aria-label={t('patches.waivePatch')} onSubmit={(event) => {
              event.preventDefault();
              const target = waiving;
              setWaiving(undefined);
              void run(() => patches.waive(target, reason, new Date(Date.now() + Number(days) * DAY_MS).toISOString()));
            }}>
              <h3>{t('patches.waiveThis')}</h3>
              <SelectField label={t('patches.reason')} value={reason} onChange={setReason} options={WAIVER_REASONS} text={statusLabel} />
              <TextField label={t('patches.daysInput')} value={days} onChange={setDays} inputMode="numeric" />
              <div className="actions">
                <button type="submit" className="primary" disabled={days.trim() === ''}>{t('patches.waive')}</button>
                <button type="button" onClick={() => setWaiving(undefined)}>{t('common.cancel')}</button>
              </div>
            </form>
          )}
          <AuditTrail entries={detail.data?.trail} />
        </>
      )}
    </DetailPanel>
  );
}
