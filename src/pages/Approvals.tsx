import { useEffect, useState } from 'react';
import { approvalApi } from '../api/services';
import { APPROVAL_STATUSES, type ApprovalPolicy, type ApprovalRequest, type ApprovalStage, type ApprovalStatus, type AuditEntry } from '../api/types';
import { useSession } from '../auth/session';
import { DetailPanel } from '../components/Detail';
import { Empty, ProblemBanner, StatusBadge } from '../components/Feedback';
import { filled, FormCard, TextField } from '../components/Form';
import { byId, ItemTable } from '../components/ItemTable';
import { SelectFilter } from '../components/SelectFilter';
import { LoadMore, Shown } from '../components/Shown';
import { when } from '../format';
import { useI18n, type Translate } from '../i18n';
import { isId, short } from '../ids';
import { useAction } from '../useAction';
import { useAsync } from '../useAsync';
import { useList } from '../useList';
import { useSelectedItem } from '../useSelectedItem';

type Tab = 'inbox' | 'requests' | 'policies';

/** Approvals are addressed to people by their id. */
export const isUserId = isId;

/** "Stage 2 of 3" - the chain a request walks, one stage at a time. */
export const stageText = (request: Pick<ApprovalRequest, 'currentStage' | 'stages' | 'status'>, t?: Translate) =>
  request.status === 'PENDING'
    ? (t ? t('approvals.stageOf', { current: request.currentStage, total: request.stages.length }) : `Stage ${request.currentStage} of ${request.stages.length}`)
    : (t ? t(request.stages.length === 1 ? 'approvals.stagesOne' : 'approvals.stagesMany', { count: request.stages.length }) : `${request.stages.length} stage${request.stages.length === 1 ? '' : 's'}`);

export function ApprovalsPage() {
  const { t } = useI18n();
  const [openId, setOpenId] = useSelectedItem();
  const [tab, setTab] = useState<Tab>(openId ? 'requests' : 'inbox');
  const show = (next: Tab) => {
    if (next !== tab) setOpenId(undefined);
    setTab(next);
  };
  return (
    <section>
      <h1>{t('nav.approvals')}</h1>
      <p className="muted">
        {t('approvals.intro')}
      </p>
      <div className="tabs" role="tablist" aria-label={t('nav.approvals')}>
        <button type="button" role="tab" aria-selected={tab === 'inbox'} onClick={() => show('inbox')}>{t('approvals.inbox')}</button>
        <button type="button" role="tab" aria-selected={tab === 'requests'} onClick={() => show('requests')}>{t('approvals.all')}</button>
        <button type="button" role="tab" aria-selected={tab === 'policies'} onClick={() => show('policies')}>{t('ops.policies')}</button>
      </div>
      {tab === 'inbox' && <InboxTab />}
      {tab === 'requests' && <RequestsTab />}
      {tab === 'policies' && <PoliciesTab />}
    </section>
  );
}

function InboxTab() {
  const { t } = useI18n();
  const { api, session } = useSession();
  const approvals = approvalApi(api);
  const me = session?.executor ?? '';
  const inbox = useList((part) => (isUserId(me) ? approvals.inbox(me, part) : Promise.resolve({ items: [], more: false })), [me]);
  const { run, error } = useAction(inbox.reload);

  if (!isUserId(me)) {
    return <p className="muted">{t('approvals.addressedTo')} <code>{me}</code>{t('approvals.notOne')}</p>;
  }
  const decide = (id: string, outcome: 'APPROVE' | 'REJECT', comment: string) => run(() => approvals.decide(id, outcome, comment));
  return (
    <>
      <ProblemBanner error={error ?? inbox.error} />
      {inbox.loading && <p className="muted">{t('common.loading')}</p>}
      {!inbox.loading && inbox.data?.length === 0 && <Empty>{t('approvals.nothingWaiting')}</Empty>}
      <ul className="cards">
        {inbox.data?.map((request) => <InboxCard key={request.id} request={request} onDecide={decide} />)}
      </ul>
      {inbox.more && <Shown list={inbox} newestFirst={false} />}
      <LoadMore list={inbox} />
    </>
  );
}

function InboxCard({ request, onDecide }: { request: ApprovalRequest; onDecide: (id: string, outcome: 'APPROVE' | 'REJECT', comment: string) => Promise<unknown> }) {
  const { t, locale } = useI18n();
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const act = async (outcome: 'APPROVE' | 'REJECT') => {
    setBusy(true);
    await onDecide(request.id, outcome, comment);
    setBusy(false);
  };
  return (
    <li className="card" aria-label={t('approvals.itemAria', { type: request.subjectType, id: short(request.subjectId) })}>
      <p>
        <strong>{request.subjectType}</strong> <code>{short(request.subjectId)}</code>
        <span className="muted"> - {stageText(request, t)}, {t(request.requiredApprovals === 1 ? 'approvals.neededOne' : 'approvals.neededMany', { count: request.requiredApprovals })}</span>
      </p>
      <Chain request={request} />
      <p className="muted">{t('approvals.askedBy')} <code>{short(request.requesterId)}</code>, {when(request.createdAt, locale)}</p>
      <div className="filters">
        <input aria-label={t('approvals.commentFor', { id: short(request.subjectId) })} placeholder={t('requests.commentOptional')} value={comment} onChange={(e) => setComment(e.target.value)} />
        <button type="button" className="primary" disabled={busy} onClick={() => act('APPROVE')}>{t('requests.approve')}</button>
        <button type="button" disabled={busy} onClick={() => act('REJECT')}>{t('requests.reject')}</button>
      </div>
    </li>
  );
}

/** The chain as a row of stages: done, current, or still ahead. */
function Chain({ request }: { request: ApprovalRequest }) {
  const { t } = useI18n();
  return (
    <ol className="chain" aria-label={t('approvals.stages')}>
      {request.stages.map((stage, index) => {
        const number = index + 1;
        const votes = request.decisions.filter((decision) => decision.stage === number).length;
        const state = request.status === 'APPROVED' || number < request.currentStage ? 'done' : number === request.currentStage && request.status === 'PENDING' ? 'current' : 'ahead';
        return (
          <li key={number} className={`chain-stage chain-${state}`}>
            {t('approvals.stageVotes', { number, votes, required: stage.requiredApprovals })} <span className="muted">({t(stage.eligibleApproverIds.length === 1 ? 'approvals.approversOne' : 'approvals.approversMany', { count: stage.eligibleApproverIds.length })})</span>
          </li>
        );
      })}
    </ol>
  );
}

function RequestsTab() {
  const { t, locale, enumValue } = useI18n();
  const { api } = useSession();
  const approvals = approvalApi(api);
  const [status, setStatus] = useState<ApprovalStatus>();
  const [selectedId, setSelectedId] = useSelectedItem();
  // One that a link opened stays open even when the list, with its filter or its first part, does not show it; one opened from the list closes when it leaves the list.
  const [linkedId] = useState(selectedId);
  const list = useList((part) => approvals.requests(status, part), [status]);
  const listed = list.data?.find((request) => request.id === selectedId);
  const left = selectedId !== undefined && selectedId !== linkedId && list.data !== undefined && !list.loading && !listed;
  useEffect(() => { if (left) setSelectedId(undefined); }, [left, setSelectedId]);
  return (
    <>
      <div className="filters">
        <SelectFilter label={t('common.status')} any={t('common.allStatuses')} options={APPROVAL_STATUSES} text={enumValue} value={status} onChange={setStatus} />
        <Shown list={list} />
      </div>
      <ProblemBanner error={list.error} />
      <div className="split">
        <ItemTable label={t('approvals.all')} items={list.data} empty={t('requests.empty')} loading={list.loading} rowKey={byId} openId={selectedId} onOpen={setSelectedId} columns={[
          { head: t('approvals.subject'), cell: (request) => `${request.subjectType} ${short(request.subjectId)}` },
          { head: t('common.status'), cell: (request) => <StatusBadge status={request.status} /> },
          { head: t('approvals.progress'), cell: (request) => stageText(request, t) },
          { head: t('approvals.asked'), cell: (request) => new Date(request.createdAt).toLocaleDateString(locale) },
        ]} />
        {selectedId && list.data && !left && <RequestDetail key={selectedId} id={selectedId} listed={listed} onClose={() => setSelectedId(undefined)} onChanged={list.reload} />}
      </div>
      <LoadMore list={list} />
    </>
  );
}

function RequestDetail({ id, listed, onClose, onChanged }: { id: string; listed: ApprovalRequest | undefined; onClose: () => void; onChanged: () => void }) {
  const { t } = useI18n();
  const { api } = useSession();
  const approvals = approvalApi(api);
  const read = useAsync<ApprovalRequest | undefined>(() => (listed ? Promise.resolve(undefined) : approvals.request(id)), [id, listed === undefined]);
  const request = listed ?? read.data;
  const audit = useAsync<AuditEntry[]>(() => approvals.auditLog(id), [id]);
  const { run, busy, error } = useAction(() => { read.reload(); audit.reload(); onChanged(); });
  return (
    <DetailPanel label={t('approvals.detail')} title={request && <>{request.subjectType} <code>{short(request.subjectId)}</code></>} error={error ?? read.error ?? audit.error} onClose={onClose}>
      {request && (
        <>
          <p><StatusBadge status={request.status} /> <span className="muted">{stageText(request, t)}</span></p>
          <Chain request={request} />
          <h3>{t('approvals.votes')}</h3>
          {request.decisions.length === 0 ? <Empty>{t('approvals.noVotes')}</Empty> : (
            <ul>
              {request.decisions.map((decision) => (
                <li key={`${decision.approverId}-${decision.decidedAt}`}>
                  {t('approvals.voteStage', { number: decision.stage })} <code>{short(decision.approverId)}</code> {t(decision.outcome === 'APPROVE' ? 'approvals.approvedLower' : 'approvals.rejectedLower')}
                  {decision.comment ? <> - {decision.comment}</> : null}
                </li>
              ))}
            </ul>
          )}
          {request.status === 'PENDING' && <button type="button" disabled={busy} onClick={() => void run(() => approvals.cancel(id))}>{t('approvals.cancel')}</button>}
        </>
      )}
      <h3>{t('itsm.history')}</h3>
      <ul>
        {audit.data?.map((entry) => <li key={`${entry.occurredAt}-${entry.action}`}>{entry.action}: {entry.detail}</li>)}
      </ul>
    </DetailPanel>
  );
}

function PoliciesTab() {
  const { t } = useI18n();
  const { api } = useSession();
  const approvals = approvalApi(api);
  const list = useAsync<ApprovalPolicy[]>(() => approvals.policies(), []);
  const [creating, setCreating] = useState(false);
  return (
    <>
      <div className="page-head">
        <h2>{t('ops.policies')}</h2>
        <button type="button" className="primary" disabled={creating} onClick={() => setCreating(true)}>{t('ops.newPolicy')}</button>
      </div>
      {creating && <NewPolicyForm onCancel={() => setCreating(false)} onCreated={() => { setCreating(false); list.reload(); }} />}
      <ProblemBanner error={list.error} />
      {list.data?.length === 0 && !list.loading && <Empty>{t('approvals.noPolicies')}</Empty>}
      <ul className="cards">
        {list.data?.map((policy) => (
          <li key={policy.id} className="card" aria-label={t('approvals.policyAria', { name: policy.name })}>
            <h3>{policy.name} <span className="muted">({t(policy.stages.length === 1 ? 'approvals.stagesOne' : 'approvals.stagesMany', { count: policy.stages.length })})</span></h3>
            <ol>
              {policy.stages.map((stage, index) => (
                <li key={index}>{t('common.of', { part: stage.requiredApprovals, whole: stage.eligibleApproverIds.length })}: {stage.eligibleApproverIds.map(short).join(', ')}</li>
              ))}
            </ol>
          </li>
        ))}
      </ul>
    </>
  );
}

interface StageDraft { required: string; approvers: string }

export function parseStages(drafts: StageDraft[], t?: Translate): { stages?: ApprovalStage[]; error?: string } {
  const stages: ApprovalStage[] = [];
  for (const [index, draft] of drafts.entries()) {
    const ids = draft.approvers.split(/[\s,;]+/).filter(Boolean);
    const bad = ids.find((id) => !isUserId(id));
    if (ids.length === 0) return { error: t ? t('approvals.stageNoApprover', { number: index + 1 }) : `Stage ${index + 1} needs at least one approver.` };
    if (bad) return { error: t ? t('approvals.stageBadId', { number: index + 1, id: bad }) : `Stage ${index + 1}: "${bad}" is not a user id.` };
    const required = Number(draft.required);
    if (!Number.isInteger(required) || required < 1 || required > ids.length) return { error: t ? t('approvals.stageRange', { number: index + 1, max: ids.length }) : `Stage ${index + 1}: approvals needed must be between 1 and ${ids.length}.` };
    stages.push({ requiredApprovals: required, eligibleApproverIds: ids });
  }
  return { stages };
}

function NewPolicyForm({ onCancel, onCreated }: { onCancel: () => void; onCreated: () => void }) {
  const { t } = useI18n();
  const { api } = useSession();
  const [name, setName] = useState('');
  const [drafts, setDrafts] = useState<StageDraft[]>([{ required: '1', approvers: '' }]);
  const update = (index: number, patch: Partial<StageDraft>) => setDrafts((current) => current.map((draft, i) => (i === index ? { ...draft, ...patch } : draft)));

  const parsed = parseStages(drafts, t);

  const create = async () => {
    await approvalApi(api).createPolicy(name.trim(), parsed.stages ?? []);
    onCreated();
  };

  return (
    <FormCard label={t('ops.newPolicy')} submitLabel={t('ops.createPolicy')} ready={filled(name)} check={() => parsed.error} onSubmit={create} onCancel={onCancel}>
      <TextField label={t('common.name')} value={name} onChange={setName} />
      {drafts.map((draft, index) => (
        <fieldset key={index}>
          <legend>{t('approvals.stageNumber', { number: index + 1 })}</legend>
          <TextField label={t('approvals.needed')} value={draft.required} onChange={(required) => update(index, { required })} type="number" min={1} aria-label={t('approvals.neededStage', { number: index + 1 })} />
          <label>{t('approvals.approverIds')}
            <textarea value={draft.approvers} onChange={(e) => update(index, { approvers: e.target.value })} aria-label={t('approvals.approversStage', { number: index + 1 })} />
          </label>
          {drafts.length > 1 && <button type="button" onClick={() => setDrafts((current) => current.filter((_, i) => i !== index))}>{t('approvals.removeStage', { number: index + 1 })}</button>}
        </fieldset>
      ))}
      <button type="button" onClick={() => setDrafts((current) => [...current, { required: '1', approvers: '' }])} disabled={drafts.length >= 10}>{t('approvals.addStage')}</button>
    </FormCard>
  );
}
