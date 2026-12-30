import { useState } from 'react';
import type { Page } from '../api/client';
import { drApi } from '../api/services';
import {
  EXERCISE_FAILURE_REASONS, EXERCISE_KINDS, EXERCISE_OUTCOMES, POLICY_STATUSES, READINESSES, RECOVERY_STRATEGIES,
  type AuditEntry, type ExerciseFailureReason, type ExerciseKind, type ExerciseOutcome, type Readiness, type RecoveryExercise, type RecoveryPlan, type RecoveryStrategy,
} from '../api/types';
import { useSession } from '../auth/session';
import { AuditTrail, DetailPanel, DetailTable, PauseOrResume, type DetailProps } from '../components/Detail';
import { StatusBadge } from '../components/Feedback';
import { filled, FormCard, optionalNumber, SelectField, TextField, type CreateProps } from '../components/Form';
import { allOf, RegisterPage } from '../components/RegisterPage';
import { localInput, when } from '../format';
import { useI18n } from '../i18n';
import { useAction } from '../useAction';
import { useAsync } from '../useAsync';

const strategyEnglish = (value: RecoveryStrategy) => RECOVERY_STRATEGIES.find((s) => s.value === value)?.label ?? value;
const kindEnglish = (value: ExerciseKind) => EXERCISE_KINDS.find((k) => k.value === value)?.label ?? value;

export function RecoveryPage() {
  const { t, locale, label, status } = useI18n();
  const { api } = useSession();
  const dr = drApi(api);
  return (
    <RegisterPage
      title={t('nav.recovery')}
      intro={t('recovery.intro')}
      summary={{
        load: () => dr.list({}),
        tiles: (all) => {
          const count = (readiness: Readiness) => all?.filter((plan) => plan.readiness === readiness).length;
          return [
            [t('recovery.ready'), count('READY')], [t('recovery.neverTested'), count('NEVER_TESTED')],
            [t('recovery.testOverdue'), count('TEST_OVERDUE')], [t('recovery.objectiveMissed'), count('OBJECTIVE_MISSED')],
            [t('recovery.lastFailed'), count('LAST_EXERCISE_FAILED')], [t('recovery.paused'), count('PAUSED')],
            [t('common.total'), all?.length],
          ];
        },
      }}
      load={(filter: Parameters<typeof dr.list>[0]) => allOf(dr.list(filter))}
      filters={[
        { name: 'readiness', label: t('recovery.readiness'), any: t('recovery.anyReadiness'), options: READINESSES, text: status },
        { name: 'status', label: t('common.status'), any: t('ops.activePaused'), options: POLICY_STATUSES, text: status },
      ]}
      table={t('recovery.plans')}
      empty={t('recovery.noPlans')}
      columns={[
        { head: t('recovery.plan'), cell: (plan) => plan.name },
        { head: t('recovery.strategy'), cell: (plan) => label(strategyEnglish(plan.strategy)).split(' (')[0] },
        { head: t('recovery.readiness'), cell: (plan) => <StatusBadge status={plan.readiness} /> },
        { head: t('recovery.lastExercise'), cell: (plan) => when(plan.lastExerciseAt, locale) ?? <span className="muted">{t('ops.noneYet')}</span> },
        { head: t('recovery.nextDue'), cell: (plan) => when(plan.nextExerciseDueAt, locale) ?? <span className="muted">-</span> },
        { head: t('common.status'), cell: (plan) => <StatusBadge status={plan.status} /> },
      ]}
      create={{ label: t('recovery.new'), form: (props) => <NewPlanForm {...props} /> }}
      detail={(props) => <PlanDetail key={props.id} {...props} />}
    />
  );
}

function NewPlanForm({ onCreated, onCancel }: CreateProps<RecoveryPlan>) {
  const { t, label: optionLabel } = useI18n();
  const { api } = useSession();
  const [name, setName] = useState('');
  const [assetId, setAssetId] = useState('');
  const [strategy, setStrategy] = useState<RecoveryStrategy>('WARM_STANDBY');
  const [rto, setRto] = useState('120');
  const [rpo, setRpo] = useState('30');
  const [every, setEvery] = useState('90');
  const [runbookRef, setRunbookRef] = useState('');

  const create = async () => onCreated(await drApi(api).create({
    name: name.trim(), assetId: assetId.trim(), strategy, rtoMinutes: Number(rto), rpoMinutes: Number(rpo), testEveryDays: Number(every),
    runbookRef: runbookRef.trim() === '' ? undefined : runbookRef.trim(),
  }));

  return (
    <FormCard label={t('recovery.new')} submitLabel={t('recovery.create')} ready={filled(name, assetId, rto, rpo, every)} onSubmit={create} onCancel={onCancel}>
      <TextField label={t('common.name')} value={name} onChange={setName} maxLength={80} />
      <TextField label={t('recovery.assetInput')} value={assetId} onChange={setAssetId} />
      <SelectField label={t('recovery.strategy')} value={strategy} onChange={setStrategy} options={RECOVERY_STRATEGIES.map((s) => s.value)} text={(value) => optionLabel(strategyEnglish(value))} />
      <TextField label={t('ops.longestRecovery')} value={rto} onChange={setRto} inputMode="numeric" />
      <TextField label={t('recovery.rpoInput')} value={rpo} onChange={setRpo} inputMode="numeric" />
      <TextField label={t('recovery.proveInput')} value={every} onChange={setEvery} inputMode="numeric" />
      <TextField label={t('recovery.runbookInput')} value={runbookRef} onChange={setRunbookRef} maxLength={64} />
    </FormCard>
  );
}

function PlanDetail({ id, onClose, onChanged }: DetailProps) {
  const { t, locale, label: optionLabel, enumValue, status: statusLabel } = useI18n();
  const { api } = useSession();
  const dr = drApi(api);
  const detail = useAsync<{ plan: RecoveryPlan; exercises: Page<RecoveryExercise>; trail: AuditEntry[] }>(async () => {
    const [plan, exercises, trail] = await Promise.all([dr.retrieve(id), dr.exercises({ planId: id }), dr.auditLog(id)]);
    return { plan, exercises, trail };
  }, [id]);
  const { run, busy, error } = useAction(() => { detail.reload(); onChanged(); });
  const [reporting, setReporting] = useState(false);
  const plan = detail.data?.plan;

  return (
    <DetailPanel label={t('recovery.detail')} title={plan?.name ?? t('recovery.plan')} error={error ?? detail.error} onClose={onClose}>
      {plan && (
        <>
          <p><StatusBadge status={plan.readiness} /> <StatusBadge status={plan.status} /></p>
          <dl>
            <dt>{t('ops.promise')}</dt><dd>{t('recovery.promise', { strategy: optionLabel(strategyEnglish(plan.strategy)).split(' (')[0].toLowerCase(), rto: plan.rtoMinutes, rpo: plan.rpoMinutes, days: plan.testEveryDays })}</dd>
            <dt>{t('ops.asset')}</dt><dd><code>{plan.assetId}</code></dd>
            {plan.runbookRef && <><dt>{t('recovery.runbook')}</dt><dd><code>{plan.runbookRef}</code></dd></>}
            {plan.nextExerciseDueAt && <><dt>{t('recovery.nextExerciseDue')}</dt><dd>{when(plan.nextExerciseDueAt, locale)}</dd></>}
            {plan.lastMeasuredMinutes !== undefined
              ? <><dt>{t('recovery.lastMeasured')}</dt><dd>{t(plan.rtoMet ? 'ops.minutesWithin' : 'ops.minutesOver', { minutes: plan.lastMeasuredMinutes ?? '' })}{plan.lastMeasuredDataLossMinutes !== undefined ? `; ${t(plan.rpoMet ? 'recovery.dataLostWithin' : 'recovery.dataLostOver', { minutes: plan.lastMeasuredDataLossMinutes })}` : ''}</dd></>
              : <><dt>{t('recovery.objectives')}</dt><dd><span className="muted">{t('recovery.notMeasured')}</span></dd></>}
            {plan.lastExerciseAt && <><dt>{t('recovery.lastExercise')}</dt><dd>{when(plan.lastExerciseAt, locale)}, {plan.lastOutcome && statusLabel(plan.lastOutcome).toLowerCase()}</dd></>}
          </dl>
          <div className="actions" aria-label={t('itsm.actions')}>
            <button type="button" disabled={busy} onClick={() => setReporting(true)}>{t('recovery.report')}</button>
            <PauseOrResume status={plan.status} busy={busy} onControl={(step) => void run(() => dr.control(id, step))} />
          </div>
          {reporting && <ReportExerciseForm planId={id} onCancel={() => setReporting(false)} onReported={() => { setReporting(false); detail.reload(); onChanged(); }} />}
          <DetailTable title={t('recovery.recentExercises')} page={detail.data?.exercises} empty={t('recovery.noExercises')} columns={[
            { head: t('ops.started'), cell: (entry) => when(entry.startedAt, locale) },
            { head: t('ops.kind'), cell: (entry) => optionLabel(kindEnglish(entry.kind)) },
            { head: t('ops.result'), cell: (entry) => entry.outcome === 'SUCCEEDED' ? statusLabel('succeeded') : <span className="field-error">{statusLabel(entry.outcome).toLowerCase()}: {entry.failureReason ? enumValue(entry.failureReason) : ''}</span> },
            { head: t('backups.took'), cell: (entry) => t('common.minutes', { count: entry.durationMinutes }) },
            { head: t('recovery.dataLost'), cell: (entry) => entry.dataLossMinutes !== undefined ? t('common.minutes', { count: entry.dataLossMinutes }) : <span className="muted">-</span> },
            { head: t('ops.by'), cell: (entry) => entry.reportedBy },
          ]} />
          <AuditTrail entries={detail.data?.trail} />
        </>
      )}
    </DetailPanel>
  );
}

function ReportExerciseForm({ planId, onReported, onCancel }: { planId: string; onReported: () => void; onCancel: () => void }) {
  const { t, label: optionLabel, status: statusLabel } = useI18n();
  const { api } = useSession();
  const [kind, setKind] = useState<ExerciseKind>('FAILOVER');
  const [outcome, setOutcome] = useState<ExerciseOutcome>('SUCCEEDED');
  const [startedAt, setStartedAt] = useState(() => localInput(-60));
  const [finishedAt, setFinishedAt] = useState(() => localInput(-1));
  const [loss, setLoss] = useState('');
  const [reason, setReason] = useState<ExerciseFailureReason>('RUNBOOK_OUTDATED');
  const failed = outcome !== 'SUCCEEDED';
  const ready = startedAt !== '' && finishedAt !== '';

  const send = async () => {
    await drApi(api).report({
      planId, kind, outcome, startedAt: new Date(startedAt).toISOString(), finishedAt: new Date(finishedAt).toISOString(),
      dataLossMinutes: optionalNumber(loss), failureReason: failed ? reason : undefined,
    });
    onReported();
  };

  return (
    <FormCard label={t('recovery.report')} submitLabel={t('recovery.reportSubmit')} ready={ready} onSubmit={send} onCancel={onCancel} inDetail>
      <SelectField label={t('ops.kind')} value={kind} onChange={setKind} options={EXERCISE_KINDS.map((k) => k.value)} text={(value) => optionLabel(kindEnglish(value))} />
      <SelectField label={t('recovery.outcome')} value={outcome} onChange={setOutcome} options={EXERCISE_OUTCOMES} text={(o) => statusLabel(o).toLowerCase()} />
      {failed && (
        <SelectField label={t('recovery.whatWrong')} value={reason} onChange={setReason} options={EXERCISE_FAILURE_REASONS} text={(r) => statusLabel(r).toLowerCase()} />
      )}
      <TextField label={t('ops.started')} value={startedAt} onChange={setStartedAt} type="datetime-local" />
      <TextField label={t('recovery.finished')} value={finishedAt} onChange={setFinishedAt} type="datetime-local" />
      <TextField label={t('recovery.dataLostInput')} value={loss} onChange={setLoss} inputMode="numeric" />
      <p className="muted">{t('recovery.durationNote')}</p>
    </FormCard>
  );
}
