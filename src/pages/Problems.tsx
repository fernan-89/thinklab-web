import { useState } from 'react';
import { PROBLEM_ACTIONS, problemApi, type ProblemAction } from '../api/services';
import { PROBLEM_PRIORITIES, PROBLEM_STATUSES, type AuditEntry, type Problem, type ProblemPriority, type ProblemStatus } from '../api/types';
import { useSession } from '../auth/session';
import { AuditTrail, DetailPanel, type DetailProps } from '../components/Detail';
import { ProblemBanner, StatusBadge } from '../components/Feedback';
import { CheckField, filled, FormCard, SelectField, TextArea, TextField, type CreateProps } from '../components/Form';
import { byId, ItemTable } from '../components/ItemTable';
import { SelectFilter } from '../components/SelectFilter';
import { LoadMore, Shown } from '../components/Shown';
import { Assignee, AssignForm, Comments, Ids, StepForm } from '../components/Ticket';
import { when } from '../format';
import { useI18n } from '../i18n';
import { isId, parseIds, short } from '../ids';
import { useAction } from '../useAction';
import { useAsync } from '../useAsync';
import { useList } from '../useList';
import { useSelectedItem } from '../useSelectedItem';

const OPEN: ProblemStatus[] = ['NEW', 'UNDER_INVESTIGATION', 'KNOWN_ERROR'];

export function ProblemsPage() {
  const { t, locale, enumValue } = useI18n();
  const { api, session } = useSession();
  const problems = problemApi(api);
  const me = session?.executor ?? '';
  const [status, setStatus] = useState<ProblemStatus>();
  const [priority, setPriority] = useState<ProblemPriority>();
  const [incident, setIncident] = useState('');
  const [openOnly, setOpenOnly] = useState(true);
  const [mine, setMine] = useState(false);
  const [selectedId, setSelectedId] = useSelectedItem();
  const [creating, setCreating] = useState(false);

  const incidentFilter = incident.trim();
  const list = useList(
    (part) => problems.list({
      status, priority, openOnly: openOnly && !status,
      assigneeId: mine && isId(me) ? me : undefined, incidentId: isId(incidentFilter) ? incidentFilter : undefined,
    }, part),
    [status, priority, openOnly, mine, me, incidentFilter],
  );

  return (
    <section>
      <div className="page-head">
        <h1>{t('nav.problems')}</h1>
        <button type="button" className="primary" onClick={() => setCreating(true)} disabled={creating}>{t('problems.new')}</button>
      </div>
      <p className="muted">{t('problems.intro')}</p>
      {creating && (
        <NewProblemForm
          onCancel={() => setCreating(false)}
          onCreated={(problem) => { setCreating(false); setSelectedId(problem.id); list.reload(); }}
        />
      )}
      <div className="filters">
        <SelectFilter label={t('common.status')} any={t('common.allStatuses')} options={PROBLEM_STATUSES} text={enumValue} value={status} onChange={setStatus} />
        <SelectFilter label={t('itsm.priority')} any={t('itsm.allPriorities')} options={PROBLEM_PRIORITIES} text={enumValue} value={priority} onChange={setPriority} />
        <input type="search" aria-label={t('problems.explains')} placeholder={t('problems.explainsId')} value={incident} onChange={(e) => setIncident(e.target.value)} />
        <CheckField label={t('itsm.openOnly')} checked={openOnly && !status} onChange={setOpenOnly} disabled={status !== undefined} />
        <CheckField label={t('itsm.assignedToMe')} checked={mine} onChange={setMine} disabled={!isId(me)} />
        <Shown list={list} />
      </div>
      <ProblemBanner error={list.error} />
      <div className="split">
        <ItemTable label={t('nav.problems')} items={list.data} empty={t('problems.empty')} loading={list.loading} rowKey={byId} openId={selectedId} onOpen={setSelectedId} columns={[
          { head: t('problems.one'), cell: (problem) => problem.title },
          { head: t('itsm.priority'), cell: (problem) => <StatusBadge status={problem.priority} /> },
          { head: t('common.status'), cell: (problem) => <StatusBadge status={problem.status} /> },
          { head: t('nav.incidents'), cell: (problem) => problem.relatedIncidentIds.length },
          { head: t('itsm.assignee'), cell: (problem) => <Assignee id={problem.assigneeId} /> },
          { head: t('itsm.opened'), cell: (problem) => when(problem.createdAt, locale) },
        ]} />
        {selectedId && <ProblemDetail key={selectedId} id={selectedId} onClose={() => setSelectedId(undefined)} onChanged={list.reload} />}
      </div>
      <LoadMore list={list} />
    </section>
  );
}

function NewProblemForm({ onCreated, onCancel }: CreateProps<Problem>) {
  const { t, enumValue } = useI18n();
  const { api } = useSession();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<ProblemPriority>('P3');
  const [incidents, setIncidents] = useState('');
  const [changes, setChanges] = useState('');
  const [assets, setAssets] = useState('');
  const ready = filled(title, description);
  const [relatedIncidents, relatedChanges, affectedAssets] = [incidents, changes, assets].map((text) => parseIds(text, (bad) => t('itsm.notAnId', { id: bad })));

  const create = async () => onCreated(await problemApi(api).create({
    title: title.trim(), description: description.trim(), priority,
    relatedIncidentIds: relatedIncidents.ids ?? [], relatedChangeIds: relatedChanges.ids ?? [], affectedAssetIds: affectedAssets.ids ?? [],
  }));

  return (
    <FormCard label={t('problems.new')} submitLabel={t('problems.open')} busyLabel={t('common.opening')} ready={ready} check={() => relatedIncidents.error ?? relatedChanges.error ?? affectedAssets.error} onSubmit={create} onCancel={onCancel}>
      <TextField label={t('itsm.title')} value={title} onChange={setTitle} maxLength={200} />
      <TextArea label={t('itsm.descriptionNoPersonal')} value={description} onChange={setDescription} maxLength={4000} />
      <SelectField label={t('itsm.priority')} value={priority} onChange={setPriority} options={PROBLEM_PRIORITIES} text={enumValue} />
      <TextArea label={t('problems.incidentIds')} value={incidents} onChange={setIncidents} />
      <TextArea label={t('problems.changeIds')} value={changes} onChange={setChanges} />
      <TextArea label={t('problems.assetIds')} value={assets} onChange={setAssets} />
    </FormCard>
  );
}

type Pending = 'analysis' | 'resolve' | 'reopen' | 'priority' | undefined;

function ProblemDetail({ id, onClose, onChanged }: DetailProps) {
  const { t, action: actionLabel, enumValue } = useI18n();
  const { api } = useSession();
  const problems = problemApi(api);
  const detail = useAsync<{ problem: Problem; trail: AuditEntry[] }>(async () => {
    const [problem, trail] = await Promise.all([problems.retrieve(id), problems.auditLog(id)]);
    return { problem, trail };
  }, [id]);
  const [pending, setPending] = useState<Pending>();
  const [rootCause, setRootCause] = useState('');
  const [workaround, setWorkaround] = useState('');
  const [text, setText] = useState('');
  const [newPriority, setNewPriority] = useState<ProblemPriority>('P3');

  const problem = detail.data?.problem;
  const isOpen = problem !== undefined && OPEN.includes(problem.status);

  const { run, busy, error } = useAction(() => { detail.reload(); onChanged(); });
  /** Moves the item on: once it is done, the step that was open and what was typed in it go away. */
  const finish = (action: () => Promise<unknown>) => run(async () => {
    await action();
    setPending(undefined);
    setText('');
  });

  function begin(next: Pending) {
    setPending(next);
    if (next === 'analysis' && problem) {
      setRootCause(problem.rootCause ?? '');
      setWorkaround(problem.workaround ?? '');
    }
    if (next === 'priority' && problem) setNewPriority(problem.priority);
  }

  function submitPending() {
    if (!problem) return;
    if (pending === 'analysis') {
      void finish(() => problems.analysis(id, { rootCause: rootCause.trim() || undefined, workaround: workaround.trim() || undefined }));
    } else if (pending === 'resolve') void finish(() => problems.resolve(id, text.trim()));
    else if (pending === 'reopen') void finish(() => problems.reopen(id, text.trim()));
    else if (pending === 'priority') {
      void finish(() => problems.update(id, {
        title: problem.title, description: problem.description, priority: newPriority, relatedIncidentIds: problem.relatedIncidentIds,
        relatedChangeIds: problem.relatedChangeIds, affectedAssetIds: problem.affectedAssetIds,
      }));
    }
  }

  const pendingReady = pending === 'analysis' ? filled(rootCause) || filled(workaround) : pending === 'priority' || filled(text);

  return (
    <DetailPanel label={t('problems.detail')} title={problem?.title ?? t('problems.one')} error={detail.error ?? error} onClose={onClose}>
      {problem && (
        <>
          <p>
            <StatusBadge status={problem.priority} /> <StatusBadge status={problem.status} />
            {problem.reopenCount > 0 && <span className="muted"> {t(problem.reopenCount === 1 ? 'itsm.reopenedOnce' : 'itsm.reopenedTimes', { count: problem.reopenCount })}</span>}
          </p>
          <p>{problem.description}</p>
          <dl>
            <dt>{t('itsm.assignee')}</dt><dd>{problem.assigneeId ? <code>{short(problem.assigneeId)}</code> : t('itsm.unassigned')}</dd>
            <dt>{t('problems.incidentsItExplains')}</dt><dd><Ids ids={problem.relatedIncidentIds} /></dd>
            <dt>{t('problems.relatedChanges')}</dt><dd><Ids ids={problem.relatedChangeIds} /></dd>
            <dt>{t('itsm.affectedAssets')}</dt><dd><Ids ids={problem.affectedAssetIds} /></dd>
            <dt>{t('itsm.rootCause')}</dt><dd>{problem.rootCause ?? <span className="muted">{t('problems.notKnownYet')}</span>}</dd>
            <dt>{t('problems.workaround')}</dt><dd>{problem.workaround ?? <span className="muted">{t('problems.noneYet')}</span>}</dd>
            {problem.resolution && <><dt>{t('itsm.resolution')}</dt><dd>{problem.resolution}</dd></>}
          </dl>

          <div className="actions" aria-label={t('itsm.actions')}>
            {PROBLEM_ACTIONS[problem.status].map(({ action, label }) => (
              <button key={action} type="button" disabled={busy} onClick={() => void finish(() => problems.control(id, action as ProblemAction))}>{actionLabel(label)}</button>
            ))}
            {(problem.status === 'UNDER_INVESTIGATION' || problem.status === 'KNOWN_ERROR') && (
              <>
                <button type="button" disabled={busy} onClick={() => begin('analysis')}>{t('problems.recordAnalysis')}</button>
                <button type="button" disabled={busy} onClick={() => begin('resolve')}>{t('itsm.resolve')}</button>
              </>
            )}
            {problem.status === 'RESOLVED' && <button type="button" disabled={busy} onClick={() => begin('reopen')}>{t('itsm.reopen')}</button>}
            {isOpen && <button type="button" disabled={busy} onClick={() => begin('priority')}>{t('problems.changePriority')}</button>}
          </div>

          {pending && (
            <StepForm label={t('problems.action')} ready={pendingReady} busy={busy} onSubmit={submitPending} onCancel={() => setPending(undefined)}>
              {pending === 'analysis' && (
                <>
                  <TextArea label={t('itsm.rootCause')} value={rootCause} onChange={setRootCause} maxLength={4000} />
                  <TextArea label={t('problems.workaround')} value={workaround} onChange={setWorkaround} maxLength={4000} />
                </>
              )}
              {(pending === 'resolve' || pending === 'reopen') && (
                <TextArea label={pending === 'resolve' ? t('problems.permanentFix') : t('itsm.whyReopened')} value={text} onChange={setText} maxLength={pending === 'resolve' ? 4000 : 500} />
              )}
              {pending === 'priority' && (
                <SelectField label={t('itsm.priority')} value={newPriority} onChange={setNewPriority} options={PROBLEM_PRIORITIES} text={enumValue} />
              )}
            </StepForm>
          )}

          {isOpen && <AssignForm busy={busy} onAssign={(userId) => run(() => problems.assign(id, userId))} />}

          <Comments comments={problem.comments} open={problem.status !== 'CLOSED' && problem.status !== 'CANCELLED'} busy={busy} onComment={(comment) => run(() => problems.comment(id, comment))} />

          <AuditTrail entries={detail.data?.trail} />
        </>
      )}
    </DetailPanel>
  );
}
