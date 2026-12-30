import { useState } from 'react';
import { alertingApi, backupApi, capacityApi, cloudInventoryApi, procurementApi, drApi, healthApi, licenseApi, patchApi, vendorApi } from '../api/services';
import {
  ALERT_CLASSES, ALERT_COMPONENTS, ALERT_STATUSES, DEFAULT_CLASS, RULE_SOURCES, SEVERITIES, classLabel, componentLabel,
  type AlertClass, type AlertComponent, type AlertRule, type AlertStatus, type Evaluation, type RuleSource, type Severity,
} from '../api/types';
import { useSession } from '../auth/session';
import { PauseOrResume } from '../components/Detail';
import { ProblemBanner, StatusBadge } from '../components/Feedback';
import { filled, FormCard, SelectField, TextField } from '../components/Form';
import { byId, ItemTable } from '../components/ItemTable';
import { SelectFilter } from '../components/SelectFilter';
import { LoadMore, Shown } from '../components/Shown';
import { localInput, when } from '../format';
import { useI18n } from '../i18n';
import { useAction } from '../useAction';
import { useAsync } from '../useAsync';
import { useList } from '../useList';

const CLASSES = ALERT_CLASSES.map(({ value }) => value);
const COMPONENTS = ALERT_COMPONENTS.map(({ value }) => value);

/** The names of the classes and of the parts of the estate, in the language of the app. */
function useKinds() {
  const { label } = useI18n();
  return {
    classText: (value?: AlertClass) => label(classLabel(value) ?? ''),
    componentText: (value?: AlertComponent) => label(componentLabel(value) ?? ''),
  };
}

export function AlertsPage() {
  const { t, locale, label: optionLabel, status: statusLabel, enumValue } = useI18n();
  const { classText, componentText } = useKinds();
  const { api } = useSession();
  const alerting = alertingApi(api);
  const [statusFilter, setStatusFilter] = useState<AlertStatus>();
  const [classFilter, setClassFilter] = useState<AlertClass>();
  const [componentFilter, setComponentFilter] = useState<AlertComponent>();
  const [creating, setCreating] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [evaluation, setEvaluation] = useState<Evaluation>();

  const rules = useAsync(() => alerting.rules(), []);
  const alerts = useList((part) => alerting.alerts({ status: statusFilter, alertClass: classFilter, component: componentFilter }, part), [statusFilter, classFilter, componentFilter]);
  const windows = useAsync(() => alerting.windows(), []);
  const { run, busy, error } = useAction(() => { rules.reload(); alerts.reload(); windows.reload(); });

  const nothing = <span className="muted">-</span>;
  const ruleName = (id: string) => rules.data?.find((rule) => rule.id === id)?.name ?? id;
  /** The class and, when the rule or the alert says one, the part of the estate: "Capacity / Storage". */
  const kind = (alertClass?: AlertClass, component?: AlertComponent) => (alertClass || component
    ? <>{classText(alertClass) || nothing}{component ? <span className="muted"> / {componentText(component)}</span> : null}</>
    : nothing);
  const noun = (source?: RuleSource) => RULE_SOURCES.find((s) => s.value === source)?.noun ?? 'check';
  const coversLabel = (rule: AlertRule) => (rule.checkId
    ? <><code>{rule.checkId}</code>{rule.source && rule.source !== 'HEALTH_CHECK' ? <span className="muted"> ({optionLabel(noun(rule.source))})</span> : null}</>
    : t('alerts.everyNounLower', { noun: optionLabel(noun(rule.source)) }));

  return (
    <section>
      <div className="page-head">
        <h1>{t('nav.alerts')}</h1>
        <div className="actions">
          <button type="button" disabled={busy} onClick={() => void run(async () => setEvaluation(await alerting.evaluate()))}>{t('alerts.evaluateNow')}</button>
          <button type="button" onClick={() => setPlanning(true)} disabled={planning}>{t('alerts.planWindow')}</button>
          <button type="button" className="primary" onClick={() => setCreating(true)} disabled={creating}>{t('alerts.newRule')}</button>
        </div>
      </div>
      <p className="muted">{t('alerts.intro')}</p>
      {evaluation && <p role="status">{t('alerts.evaluation', { opened: evaluation.opened, resolved: evaluation.resolved, incidents: evaluation.incidentsOpened, reopened: evaluation.reopened, notified: evaluation.notified })}</p>}
      <ProblemBanner error={error} />
      {creating && <NewRuleForm onCancel={() => setCreating(false)} onCreated={() => { setCreating(false); rules.reload(); }} />}
      {planning && <NewWindowForm onCancel={() => setPlanning(false)} onCreated={() => { setPlanning(false); windows.reload(); }} />}

      <h2>{t('alerts.rules')}</h2>
      <p className="muted">{t('alerts.rulesNote')}</p>
      <ProblemBanner error={rules.error} />
      <ItemTable label={t('alerts.rules')} items={rules.data} empty={t('alerts.noRules')} loading={rules.loading} rowKey={byId} columns={[
        { head: t('alerts.rule'), cell: (rule) => rule.name },
        { head: t('alerts.covers'), cell: coversLabel },
        { head: t('alerts.class'), cell: (rule) => kind(rule.alertClass, rule.component) },
        { head: t('itsm.impact'), cell: (rule) => enumValue(rule.impact) },
        { head: t('itsm.urgency'), cell: (rule) => enumValue(rule.urgency) },
        { head: t('alerts.tells'), cell: (rule) => rule.notifyTarget ? <code>{rule.notifyTarget}</code> : nothing },
        { head: t('alerts.escalates'), cell: (rule) => rule.escalateTarget ? <><code>{rule.escalateTarget}</code> {t('alerts.afterMinutes', { minutes: rule.escalateAfterMinutes ?? '' })}</> : nothing },
        { head: t('alerts.reopensWithin'), cell: (rule) => rule.reopenWithinMinutes > 0 ? t('common.minutes', { count: rule.reopenWithinMinutes }) : t('integrations.never') },
        { head: t('common.status'), cell: (rule) => <StatusBadge status={rule.status} /> },
        { cell: (rule) => <PauseOrResume status={rule.status} busy={busy} onControl={(step) => void run(() => alerting.controlRule(rule.id, step))} /> },
      ]} />

      <h2>{t('alerts.windows')}</h2>
      <p className="muted">{t('alerts.windowsNote')}</p>
      <ProblemBanner error={windows.error} />
      <ItemTable label={t('alerts.windows')} items={windows.data} empty={t('alerts.noWindows')} loading={windows.loading} rowKey={byId} columns={[
        { head: t('alerts.window'), cell: (window) => window.name },
        { head: t('alerts.covers'), cell: (window) => window.checkId ? <code>{window.checkId}</code> : t('alerts.everyCheckLower') },
        { head: t('alerts.from'), cell: (window) => when(window.startsAt, locale) },
        { head: t('alerts.until'), cell: (window) => when(window.endsAt, locale) },
        { head: t('common.status'), cell: (window) => <StatusBadge status={window.status} /> },
        { cell: (window) => window.status === 'ACTIVE' && <button type="button" disabled={busy} onClick={() => void run(() => alerting.cancelWindow(window.id))}>{t('alerts.cancelWindow')}</button> },
      ]} />

      <h2>{t('nav.alerts')}</h2>
      <div className="filters">
        <SelectFilter label={t('alerts.alertStatus')} any={t('alerts.openResolved')} options={ALERT_STATUSES} text={statusLabel} value={statusFilter} onChange={setStatusFilter} />
        <SelectFilter label={t('alerts.alertClass')} any={t('alerts.anyClass')} options={CLASSES} text={classText} value={classFilter} onChange={setClassFilter} />
        <SelectFilter label={t('alerts.alertComponent')} any={t('alerts.anyComponent')} options={COMPONENTS} text={componentText} value={componentFilter} onChange={setComponentFilter} />
        <Shown list={alerts} />
      </div>
      <ProblemBanner error={alerts.error} />
      <ItemTable label={t('nav.alerts')} items={alerts.data} empty={t('alerts.noAlerts')} loading={alerts.loading} rowKey={byId} columns={[
        { head: t('health.check'), cell: (alert) => alert.checkName },
        { head: t('alerts.class'), cell: (alert) => kind(alert.alertClass, alert.component) },
        { head: t('common.status'), cell: (alert) => <><StatusBadge status={alert.status} />{alert.reopenCount > 0 && <span className="muted"> {t('alerts.reopenedTimes', { count: alert.reopenCount })}</span>}</> },
        { head: t('itsm.opened'), cell: (alert) => when(alert.openedAt, locale) },
        { head: t('alerts.resolved'), cell: (alert) => when(alert.resolvedAt, locale) ?? nothing },
        { head: t('alerts.why'), cell: (alert) => alert.lastError ?? nothing },
        { head: t('incidents.one'), cell: (alert) => alert.incidentId ? <code>{alert.incidentId}</code> : <span className="field-error">{alert.problem ?? t('health.notYet')}</span> },
        { head: t('alerts.rule'), cell: (alert) => ruleName(alert.ruleId) },
        { head: t('alerts.notices'), cell: (alert) => alert.notices.length === 0 ? nothing : alert.notices.map((notice) => (
          <div key={notice.notice} title={notice.lastError}>{notice.notice} {notice.sentAt ? t('alerts.sent') : t('alerts.failed', { attempts: notice.attempts })}</div>
        )) },
      ]} />
      <LoadMore list={alerts} />
    </section>
  );
}

function NewRuleForm({ onCreated, onCancel }: { onCreated: () => void; onCancel: () => void }) {
  const { t, label: optionLabel, status: statusLabel } = useI18n();
  const { classText, componentText } = useKinds();
  const { api } = useSession();
  const [source, setSource] = useState<RuleSource>('HEALTH_CHECK');
  const checks = useAsync<{ id: string; name: string }[]>(() => {
    if (source === 'BACKUP') return backupApi(api).list({});
    if (source === 'PATCH') return patchApi(api).list({});
    if (source === 'CAPACITY') return capacityApi(api).list({});
    if (source === 'DR') return drApi(api).list({});
    if (source === 'CLOUD_INVENTORY') return cloudInventoryApi(api).list({}).then((resources) => resources.items);
    if (source === 'PROCUREMENT') return procurementApi(api).list({ status: 'ORDERED' }).then((orders) => orders.items.map((order) => ({ id: order.id, name: order.reference })));
    if (source === 'LICENSE') return licenseApi(api).list({}).then((licenses) => licenses.map((license) => ({ id: license.id, name: license.product })));
    if (source === 'VENDOR') return vendorApi(api).agreements({}).then((agreements) => agreements.map((agreement) => ({ id: agreement.id, name: agreement.reference })));
    return healthApi(api).list({});
  }, [source]);
  const [name, setName] = useState('');
  const [checkId, setCheckId] = useState('');
  const [impact, setImpact] = useState<Severity>('MEDIUM');
  const [urgency, setUrgency] = useState<Severity>('MEDIUM');
  const [alertClass, setAlertClass] = useState<AlertClass | ''>('');
  const [component, setComponent] = useState<AlertComponent | ''>('');
  const [requesterId, setRequesterId] = useState('');
  const [notifyTarget, setNotifyTarget] = useState('');
  const [escalateTarget, setEscalateTarget] = useState('');
  const [escalateAfter, setEscalateAfter] = useState('15');
  const [reopenWithin, setReopenWithin] = useState('30');

  const create = async () => {
    await alertingApi(api).createRule({
      name: name.trim(), source: source === 'HEALTH_CHECK' ? undefined : source, checkId: checkId || undefined, impact, urgency, requesterId: requesterId.trim(),
      notifyTarget: notifyTarget.trim() || undefined,
      escalateTarget: escalateTarget.trim() || undefined,
      escalateAfterMinutes: escalateTarget.trim() ? Number(escalateAfter) : undefined,
      reopenWithinMinutes: Number(reopenWithin),
      alertClass: alertClass || undefined,
      component: component || undefined,
    });
    onCreated();
  };

  return (
    <FormCard label={t('alerts.newRule')} submitLabel={t('alerts.createRule')} ready={filled(name, requesterId)} onSubmit={create} onCancel={onCancel}>
      <TextField label={t('common.name')} value={name} onChange={setName} maxLength={80} />
      <SelectField label={t('alerts.watches')} value={source} onChange={(next) => { setSource(next); setCheckId(''); }} options={RULE_SOURCES.map((s) => s.value)} text={(value) => optionLabel(RULE_SOURCES.find((s) => s.value === value)?.label ?? value)} />
      <label>{t('alerts.covers')}
        <select value={checkId} onChange={(e) => setCheckId(e.target.value)}>
          <option value="">{t('alerts.everyNoun', { noun: optionLabel(RULE_SOURCES.find((s) => s.value === source)?.noun ?? 'check') })}</option>
          {checks.data?.map((check) => <option key={check.id} value={check.id}>{check.name}</option>)}
        </select>
      </label>
      <SelectField label={t('itsm.impact')} value={impact} onChange={setImpact} options={SEVERITIES} text={statusLabel} />
      <SelectField label={t('itsm.urgency')} value={urgency} onChange={setUrgency} options={SEVERITIES} text={statusLabel} />
      <SelectField label={t('alerts.class')} value={alertClass} onChange={setAlertClass} options={CLASSES} text={classText} none={t('alerts.sameAsWatched', { class: classText(DEFAULT_CLASS[source]) })} />
      <SelectField label={t('alerts.component')} value={component} onChange={setComponent} options={COMPONENTS} text={componentText} none={t('alerts.notSaid')} />
      <TextField label={t('alerts.requesterInput')} value={requesterId} onChange={setRequesterId} />
      <TextField label={t('alerts.tellInput')} value={notifyTarget} onChange={setNotifyTarget} placeholder="THINKLAB_ALERT_HOOK_OPS" />
      <TextField label={t('alerts.escalateInput')} value={escalateTarget} onChange={setEscalateTarget} placeholder="THINKLAB_ALERT_HOOK_ONCALL" />
      {escalateTarget.trim() !== '' && (
        <TextField label={t('alerts.escalateAfterInput')} value={escalateAfter} onChange={setEscalateAfter} type="number" min={1} max={1440} />
      )}
      <TextField label={t('alerts.reopenInput')} value={reopenWithin} onChange={setReopenWithin} type="number" min={0} max={1440} />
      <p className="muted">{t('alerts.webhookNote')}</p>
    </FormCard>
  );
}

function NewWindowForm({ onCreated, onCancel }: { onCreated: () => void; onCancel: () => void }) {
  const { t } = useI18n();
  const { api } = useSession();
  const checks = useAsync(() => healthApi(api).list({}), []);
  const [name, setName] = useState('');
  const [checkId, setCheckId] = useState('');
  const [startsAt, setStartsAt] = useState(() => localInput(0));
  const [endsAt, setEndsAt] = useState(() => localInput(60));
  const ready = filled(name, startsAt, endsAt);

  const create = async () => {
    await alertingApi(api).createWindow({ name: name.trim(), checkId: checkId || undefined, startsAt: new Date(startsAt).toISOString(), endsAt: new Date(endsAt).toISOString() });
    onCreated();
  };

  return (
    <FormCard label={t('alerts.planWindow')} submitLabel={t('alerts.createWindow')} ready={ready} onSubmit={create} onCancel={onCancel}>
      <TextField label={t('common.name')} value={name} onChange={setName} maxLength={80} />
      <label>{t('alerts.covers')}
        <select value={checkId} onChange={(e) => setCheckId(e.target.value)}>
          <option value="">{t('alerts.everyCheck')}</option>
          {checks.data?.map((check) => <option key={check.id} value={check.id}>{check.name}</option>)}
        </select>
      </label>
      <TextField label={t('alerts.from')} value={startsAt} onChange={setStartsAt} type="datetime-local" />
      <TextField label={t('alerts.until')} value={endsAt} onChange={setEndsAt} type="datetime-local" />
      <p className="muted">{t('alerts.windowNote')}</p>
    </FormCard>
  );
}
