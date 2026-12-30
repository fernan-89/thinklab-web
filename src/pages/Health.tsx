import { useState } from 'react';
import type { Page } from '../api/client';
import { healthApi } from '../api/services';
import { CHECK_STATUSES, CHECK_TYPES, HEALTHS, type AuditEntry, type CheckType, type HealthCheck, type ProbeResult } from '../api/types';
import { useSession } from '../auth/session';
import { AuditTrail, DetailPanel, PauseOrResume, type DetailProps } from '../components/Detail';
import { StatusBadge } from '../components/Feedback';
import { filled, FormCard, optionalNumber, SelectField, TextField, type CreateProps } from '../components/Form';
import { ItemTable } from '../components/ItemTable';
import { allOf, RegisterPage } from '../components/RegisterPage';
import { AndMore } from '../components/Shown';
import { useI18n } from '../i18n';
import { useAction } from '../useAction';
import { useAsync } from '../useAsync';

export function HealthPage() {
  const { t, locale, status } = useI18n();
  const { api } = useSession();
  const health = healthApi(api);
  return (
    <RegisterPage
      title={t('nav.health')}
      intro={t('health.intro')}
      summary={{
        load: () => health.summary(),
        tiles: (summary) => [
          [t('health.up'), summary?.up], [t('health.down'), summary?.down], [t('health.notKnownYet'), summary?.unknown],
          [t('ops.paused'), summary?.paused], [t('common.total'), summary?.total],
        ],
      }}
      load={(filter: Parameters<typeof health.list>[0]) => allOf(health.list(filter))}
      filters={[
        { name: 'health', label: t('nav.health'), any: t('health.any'), options: HEALTHS, text: status },
        { name: 'status', label: t('common.status'), any: t('ops.activePaused'), options: CHECK_STATUSES, text: status },
      ]}
      table={t('health.checks')}
      empty={t('health.noChecks')}
      columns={[
        { head: t('health.check'), cell: (check) => check.name },
        { head: t('health.type'), cell: (check) => check.type },
        { head: t('health.target'), cell: (check) => <code>{check.target}</code> },
        { head: t('nav.health'), cell: (check) => <StatusBadge status={check.health} /> },
        { head: t('health.lastProbe'), cell: (check) => check.lastCheckedAt
          ? <>{new Date(check.lastCheckedAt).toLocaleTimeString(locale)} ({check.lastLatencyMillis ?? '-'} ms){check.lastError ? <span className="field-error"> {check.lastError}</span> : null}</>
          : <span className="muted">{t('health.notYet')}</span> },
        { head: t('common.status'), cell: (check) => <StatusBadge status={check.status} /> },
      ]}
      create={{ label: t('health.new'), form: (props) => <NewCheckForm {...props} /> }}
      detail={(props) => <CheckDetail key={props.id} {...props} />}
    />
  );
}

function NewCheckForm({ onCreated, onCancel }: CreateProps<HealthCheck>) {
  const { t } = useI18n();
  const { api } = useSession();
  const [name, setName] = useState('');
  const [type, setType] = useState<CheckType>('HTTP');
  const [target, setTarget] = useState('');
  const [interval, setIntervalValue] = useState('');
  const [timeout, setTimeoutValue] = useState('');
  const [expected, setExpected] = useState('');
  const [failures, setFailures] = useState('');

  const create = async () => onCreated(await healthApi(api).create({
    name: name.trim(), type, target: target.trim(), intervalSeconds: optionalNumber(interval), timeoutMillis: optionalNumber(timeout),
    expectedStatus: type === 'HTTP' ? optionalNumber(expected) : undefined, failureThreshold: optionalNumber(failures),
  }));

  return (
    <FormCard label={t('health.new')} submitLabel={t('health.start')} busyLabel={t('health.starting')} ready={filled(name, target)} onSubmit={create} onCancel={onCancel}>
      <TextField label={t('common.name')} value={name} onChange={setName} maxLength={80} />
      <SelectField label={t('health.type')} value={type} onChange={setType} options={CHECK_TYPES} />
      <TextField label={t(type === 'HTTP' ? 'health.addressInput' : 'health.hostPort')} value={target} onChange={setTarget} maxLength={300} placeholder={type === 'HTTP' ? 'https://intranet.acme.test/health' : 'db.internal:5432'} />
      <TextField label={t('health.everyInput')} value={interval} onChange={setIntervalValue} inputMode="numeric" />
      <TextField label={t('health.timeoutInput')} value={timeout} onChange={setTimeoutValue} inputMode="numeric" />
      {type === 'HTTP' && <TextField label={t('health.expectedInput')} value={expected} onChange={setExpected} inputMode="numeric" />}
      <TextField label={t('health.failuresInput')} value={failures} onChange={setFailures} inputMode="numeric" />
    </FormCard>
  );
}

function CheckDetail({ id, onClose, onChanged }: DetailProps) {
  const { t, locale, status: statusLabel } = useI18n();
  const { api } = useSession();
  const health = healthApi(api);
  const detail = useAsync<{ check: HealthCheck; results: Page<ProbeResult>; trail: AuditEntry[] }>(async () => {
    const [check, results, trail] = await Promise.all([health.retrieve(id), health.results(id), health.auditLog(id)]);
    return { check, results, trail };
  }, [id]);
  const { run, busy, error } = useAction(() => { detail.reload(); onChanged(); });
  const check = detail.data?.check;

  return (
    <DetailPanel label={t('health.detail')} title={check?.name ?? t('health.check')} error={error ?? detail.error} onClose={onClose}>
      {check && (
        <>
          <p><StatusBadge status={check.health} /> <StatusBadge status={check.status} /></p>
          <dl>
            <dt>{t('health.target')}</dt><dd><code>{check.target}</code></dd>
            <dt>{t('health.probed')}</dt><dd>{t('health.probedEvery', { seconds: check.intervalSeconds, millis: check.timeoutMillis })}</dd>
            <dt>{t('health.downAfter')}</dt><dd>{t('health.thresholds', { down: check.failureThreshold, up: check.successThreshold })}</dd>
            {check.expectedStatus && <><dt>{t('health.expected')}</dt><dd>{check.expectedStatus}</dd></>}
            {check.consecutiveFailures > 0 && <><dt>{t('health.failingFor')}</dt><dd>{t('health.failingProbes', { count: check.consecutiveFailures })}</dd></>}
            {check.lastStateChangeAt && <><dt>{t('health.lastChange')}</dt><dd>{new Date(check.lastStateChangeAt).toLocaleString(locale)}</dd></>}
          </dl>
          <div className="actions" aria-label={t('itsm.actions')}>
            <button type="button" disabled={busy} onClick={() => void run(() => health.run(id))}>{t('health.probeNow')}</button>
            <PauseOrResume status={check.status} busy={busy} onControl={(step) => void run(() => health.control(id, step))} />
          </div>
          <h3>{t('health.recentProbes')}</h3>
          <ItemTable label={t('health.recentProbes')} items={detail.data?.results.items} empty={t('health.noProbes')} rowKey={(result) => result.at} columns={[
            { head: t('audit.col.when'), cell: (result) => new Date(result.at).toLocaleTimeString(locale) },
            { head: t('ops.result'), cell: (result) => result.ok ? statusLabel('up') : <span className="field-error">{result.error}</span> },
            { head: t('common.status'), cell: (result) => result.statusCode ?? '-' },
            { head: t('health.latency'), cell: (result) => `${result.latencyMillis} ms` },
          ]} />
          <AndMore page={detail.data?.results} />
          <AuditTrail entries={detail.data?.trail} />
        </>
      )}
    </DetailPanel>
  );
}
