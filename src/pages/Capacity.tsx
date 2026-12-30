import { useState } from 'react';
import type { Page } from '../api/client';
import { capacityApi } from '../api/services';
import {
  CAPACITY_FORECASTS, CAPACITY_LEVELS, CAPACITY_METRICS, POLICY_STATUSES,
  type AuditEntry, type CapacityLevel, type CapacityMetric, type CapacityPolicy, type CapacitySample,
} from '../api/types';
import { useSession } from '../auth/session';
import { AuditTrail, DetailPanel, DetailTable, PauseOrResume, type DetailProps } from '../components/Detail';
import { StatusBadge } from '../components/Feedback';
import { filled, FormCard, SelectField, TextField, type CreateProps } from '../components/Form';
import { allOf, RegisterPage } from '../components/RegisterPage';
import { when } from '../format';
import { useI18n, type Translate } from '../i18n';
import { useAction } from '../useAction';
import { useAsync } from '../useAsync';

const percent = (value?: number) => (value === undefined ? undefined : `${value.toFixed(1)}%`);

/** Where the trend leads, in words a person can read. */
function runsOut(policy: CapacityPolicy, t: Translate): string {
  switch (policy.forecast) {
    case 'WITHIN_HORIZON':
    case 'BEYOND_HORIZON':
      return policy.daysToLimit === 0 ? t('capacity.now') : t('capacity.inDays', { days: policy.daysToLimit?.toFixed(1) ?? '' });
    case 'STABLE':
      return t('capacity.notGrowing');
    case 'NOT_ENOUGH_DATA':
      return t('capacity.notEnough');
    default:
      return '-';
  }
}

export function CapacityPage() {
  const { t, enumValue, status } = useI18n();
  const { api } = useSession();
  const capacity = capacityApi(api);
  return (
    <RegisterPage
      title={t('nav.capacity')}
      intro={t('capacity.intro')}
      summary={{
        load: () => capacity.list({}),
        tiles: (all) => {
          const count = (level: CapacityLevel) => all?.filter((policy) => policy.level === level).length;
          return [
            [t('capacity.critical'), count('CRITICAL')], [t('capacity.warning'), count('WARNING')], ['OK', count('OK')],
            [t('capacity.noData'), count('NO_DATA')], [t('ops.paused'), count('PAUSED')], [t('common.total'), all?.length],
          ];
        },
      }}
      load={(filter: Parameters<typeof capacity.list>[0]) => allOf(capacity.list(filter))}
      filters={[
        { name: 'level', label: t('ops.level'), any: t('capacity.anyLevel'), options: CAPACITY_LEVELS, text: status },
        { name: 'forecast', label: t('capacity.forecast'), any: t('capacity.anyForecast'), options: CAPACITY_FORECASTS, text: status },
        { name: 'metric', label: t('ops.metric'), any: t('capacity.anyMetric'), options: CAPACITY_METRICS, text: status },
        { name: 'status', label: t('common.status'), any: t('ops.activePaused'), options: POLICY_STATUSES, text: status },
      ]}
      table={t('ops.policies')}
      empty={t('ops.noPolicies')}
      columns={[
        { head: t('ops.policy'), cell: (policy) => policy.name },
        { head: t('ops.metric'), cell: (policy) => enumValue(policy.metric) },
        { head: t('ops.level'), cell: (policy) => <><StatusBadge status={policy.level} />{policy.stale && <span className="stale-note"> {t('capacity.noRecentSample')}</span>}</> },
        { head: t('capacity.used'), cell: (policy) => percent(policy.utilisationPercent) ?? <span className="muted">-</span> },
        { head: t('capacity.runsOut'), cell: (policy) => runsOut(policy, t) },
        { head: t('common.status'), cell: (policy) => <StatusBadge status={policy.status} /> },
      ]}
      create={{ label: t('ops.newPolicy'), form: (props) => <NewPolicyForm {...props} /> }}
      detail={(props) => <PolicyDetail key={props.id} {...props} />}
    />
  );
}

function NewPolicyForm({ onCreated, onCancel }: CreateProps<CapacityPolicy>) {
  const { t, status } = useI18n();
  const { api } = useSession();
  const [name, setName] = useState('');
  const [assetId, setAssetId] = useState('');
  const [metric, setMetric] = useState<CapacityMetric>('DISK');
  const [limit, setLimit] = useState('');
  const [warn, setWarn] = useState('70');
  const [critical, setCritical] = useState('90');
  const [windowDays, setWindowDays] = useState('30');
  const [horizonDays, setHorizonDays] = useState('30');
  const [reportEvery, setReportEvery] = useState('24');

  const create = async () => onCreated(await capacityApi(api).create({
    name: name.trim(), assetId: assetId.trim(), metric, limit: Number(limit), warnPercent: Number(warn), criticalPercent: Number(critical),
    windowDays: Number(windowDays), horizonDays: Number(horizonDays), reportEveryHours: Number(reportEvery),
  }));

  return (
    <FormCard label={t('ops.newPolicy')} submitLabel={t('ops.createPolicy')} ready={filled(name, assetId, limit, warn, critical, windowDays, horizonDays, reportEvery)} onSubmit={create} onCancel={onCancel}>
      <TextField label={t('common.name')} value={name} onChange={setName} maxLength={80} />
      <TextField label={t('capacity.assetInput')} value={assetId} onChange={setAssetId} />
      <SelectField label={t('ops.metric')} value={metric} onChange={setMetric} options={CAPACITY_METRICS} text={status} />
      <TextField label={t('capacity.limitInput')} value={limit} onChange={setLimit} inputMode="decimal" />
      <TextField label={t('capacity.warnInput')} value={warn} onChange={setWarn} inputMode="numeric" />
      <TextField label={t('capacity.criticalInput')} value={critical} onChange={setCritical} inputMode="numeric" />
      <TextField label={t('capacity.trendInput')} value={windowDays} onChange={setWindowDays} inputMode="numeric" />
      <TextField label={t('capacity.runOutInput')} value={horizonDays} onChange={setHorizonDays} inputMode="numeric" />
      <TextField label={t('capacity.reportsInput')} value={reportEvery} onChange={setReportEvery} inputMode="numeric" />
    </FormCard>
  );
}

function PolicyDetail({ id, onClose, onChanged }: DetailProps) {
  const { t, locale, status } = useI18n();
  const { api } = useSession();
  const capacity = capacityApi(api);
  const detail = useAsync<{ policy: CapacityPolicy; samples: Page<CapacitySample>; trail: AuditEntry[] }>(async () => {
    const [policy, samples, trail] = await Promise.all([capacity.retrieve(id), capacity.samples({ policyId: id }), capacity.auditLog(id)]);
    return { policy, samples, trail };
  }, [id]);
  const { run, busy, error } = useAction(() => { detail.reload(); onChanged(); });
  const policy = detail.data?.policy;

  return (
    <DetailPanel label={t('ops.policyDetail')} title={policy?.name ?? t('ops.policy')} error={error ?? detail.error} onClose={onClose}>
      {policy && (
        <>
          <p><StatusBadge status={policy.level} /> <StatusBadge status={policy.status} />{policy.forecast && <> <StatusBadge status={policy.forecast} /></>}</p>
          <dl>
            <dt>{t('capacity.watch')}</dt><dd>{t('capacity.watching', { metric: status(policy.metric), limit: policy.limit, warn: policy.warnPercent, critical: policy.criticalPercent })}</dd>
            <dt>{t('ops.asset')}</dt><dd><code>{policy.assetId}</code></dd>
            {policy.lastValue !== undefined && <><dt>{t('capacity.latest')}</dt><dd>{t('capacity.latestText', { value: policy.lastValue, percent: percent(policy.utilisationPercent) ?? '', when: when(policy.lastMeasuredAt, locale) ?? '' })}{policy.stale ? t('licences.stale') : ''}</dd></>}
            <dt>{t('capacity.trend')}</dt><dd>{t('capacity.trendText', { days: policy.windowDays, runsOut: runsOut(policy, t), around: policy.projectedExhaustionAt ? t('capacity.around', { when: when(policy.projectedExhaustionAt, locale) ?? '' }) : '' })}</dd>
            <dt>{t('capacity.reports')}</dt><dd>{t('capacity.reportsText', { hours: policy.reportEveryHours, days: policy.horizonDays })}</dd>
          </dl>
          <div className="actions" aria-label={t('itsm.actions')}>
            <PauseOrResume status={policy.status} busy={busy} onControl={(step) => void run(() => capacity.control(id, step))} />
          </div>
          <DetailTable title={t('capacity.recentSamples')} page={detail.data?.samples} empty={t('capacity.noSamples')} columns={[
            { head: t('capacity.taken'), cell: (sample) => when(sample.measuredAt, locale) },
            { head: t('capacity.value'), cell: (sample) => sample.value },
            { head: t('ops.by'), cell: (sample) => sample.reportedBy },
          ]} />
          <AuditTrail entries={detail.data?.trail} />
        </>
      )}
    </DetailPanel>
  );
}
