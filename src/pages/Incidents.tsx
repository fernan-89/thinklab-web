import { useState } from 'react';
import { INCIDENT_ACTIONS, incidentApi, type IncidentAction } from '../api/services';
import {
  INCIDENT_LEVELS, INCIDENT_PRIORITIES, INCIDENT_STATUSES,
  type AuditEntry, type Incident, type IncidentImpact, type IncidentPriority, type IncidentSla, type IncidentStatus,
} from '../api/types';
import { useSession } from '../auth/session';
import { AuditTrail, DetailPanel, type DetailProps } from '../components/Detail';
import { ProblemBanner, StatusBadge } from '../components/Feedback';
import { CheckField, filled, FormCard, SelectField, TextArea, TextField } from '../components/Form';
import { byId, ItemTable } from '../components/ItemTable';
import { SelectFilter } from '../components/SelectFilter';
import { LoadMore, Shown } from '../components/Shown';
import { Assignee, AssignForm, Comments, Ids, StepForm } from '../components/Ticket';
import { ifAllowed } from '../errors';
import { when } from '../format';
import { useI18n } from '../i18n';
import { isId, parseIds, short } from '../ids';
import { useAction } from '../useAction';
import { useAsync } from '../useAsync';
import { useList } from '../useList';
import { useSelectedItem } from '../useSelectedItem';

const OPEN: IncidentStatus[] = ['NEW', 'ACKNOWLEDGED', 'IN_PROGRESS', 'ON_HOLD'];

/** The ITIL matrix the service uses (ADR-030), only to preview the priority while the form is filled in: the service derives the real one. */
export function previewPriority(impact: IncidentImpact, urgency: IncidentImpact): IncidentPriority {
  const score = INCIDENT_LEVELS.indexOf(impact) + INCIDENT_LEVELS.indexOf(urgency);
  return (['P4', 'P4', 'P3', 'P2', 'P1'] as IncidentPriority[])[score];
}

function Sla({ label, sla }: { label: string; sla?: IncidentSla }) {
  const { t, locale } = useI18n();
  if (!sla) return null;
  return <span className="sla" title={t('itsm.slaDue', { label, when: new Date(sla.dueAt).toLocaleString(locale) })}>{label} <StatusBadge status={sla.state} /></span>;
}

export function IncidentsPage() {
  const { t, locale, enumValue } = useI18n();
  const { api, session } = useSession();
  const incidents = incidentApi(api);
  const me = session?.executor ?? '';
  const [status, setStatus] = useState<IncidentStatus>();
  const [priority, setPriority] = useState<IncidentPriority>();
  const [openOnly, setOpenOnly] = useState(true);
  const [mine, setMine] = useState(false);
  const [selectedId, setSelectedId] = useSelectedItem();
  const [creating, setCreating] = useState(false);

  const list = useList(
    (part) => incidents.list({ status, priority, openOnly: openOnly && !status, assigneeId: mine && isId(me) ? me : undefined }, part),
    [status, priority, openOnly, mine, me],
  );

  return (
    <section>
      <div className="page-head">
        <h1>{t('nav.incidents')}</h1>
        <button type="button" className="primary" onClick={() => setCreating(true)} disabled={creating}>{t('incidents.new')}</button>
      </div>
      <p className="muted">{t('incidents.intro')}</p>
      {creating && (
        <NewIncidentForm
          me={me}
          onCancel={() => setCreating(false)}
          onCreated={(incident) => { setCreating(false); setSelectedId(incident.id); list.reload(); }}
        />
      )}
      <div className="filters">
        <SelectFilter label={t('common.status')} any={t('common.allStatuses')} options={INCIDENT_STATUSES} text={enumValue} value={status} onChange={setStatus} />
        <SelectFilter label={t('itsm.priority')} any={t('itsm.allPriorities')} options={INCIDENT_PRIORITIES} text={enumValue} value={priority} onChange={setPriority} />
        <CheckField label={t('itsm.openOnly')} checked={openOnly && !status} onChange={setOpenOnly} disabled={status !== undefined} />
        <CheckField label={t('itsm.assignedToMe')} checked={mine} onChange={setMine} disabled={!isId(me)} />
        <Shown list={list} />
      </div>
      <ProblemBanner error={list.error} />
      <div className="split">
        <ItemTable label={t('nav.incidents')} items={list.data} empty={t('incidents.empty')} loading={list.loading} rowKey={byId} openId={selectedId} onOpen={setSelectedId} columns={[
          { head: t('incidents.one'), cell: (incident) => incident.title },
          { head: t('itsm.priority'), cell: (incident) => <StatusBadge status={incident.priority} /> },
          { head: t('common.status'), cell: (incident) => <StatusBadge status={incident.status} /> },
          { head: t('incidents.sla'), cell: (incident) => <><Sla label={t('incidents.response')} sla={incident.response} /> <Sla label={t('itsm.resolution')} sla={incident.resolution} /></> },
          { head: t('itsm.assignee'), cell: (incident) => <Assignee id={incident.assigneeId} /> },
          { head: t('itsm.opened'), cell: (incident) => when(incident.createdAt, locale) },
        ]} />
        {selectedId && <IncidentDetail key={selectedId} id={selectedId} onClose={() => setSelectedId(undefined)} onChanged={list.reload} />}
      </div>
      <LoadMore list={list} />
    </section>
  );
}

function NewIncidentForm({ me, onCreated, onCancel }: { me: string; onCreated: (incident: Incident) => void; onCancel: () => void }) {
  const { t, enumValue } = useI18n();
  const { api } = useSession();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [impact, setImpact] = useState<IncidentImpact>('MEDIUM');
  const [urgency, setUrgency] = useState<IncidentImpact>('MEDIUM');
  const [assets, setAssets] = useState('');
  const [requester, setRequester] = useState(isId(me) ? me : '');
  const ready = filled(title, description) && isId(requester.trim());
  const parsed = parseIds(assets, (bad) => t('itsm.notAnId', { id: bad }));

  const create = async () => onCreated(await incidentApi(api).create({
    title: title.trim(), description: description.trim(), impact, urgency, affectedAssetIds: parsed.ids ?? [], requesterId: requester.trim(),
  }));

  return (
    <FormCard label={t('incidents.new')} submitLabel={t('incidents.open')} busyLabel={t('common.opening')} ready={ready} check={() => parsed.error} onSubmit={create} onCancel={onCancel}>
      <TextField label={t('itsm.title')} value={title} onChange={setTitle} maxLength={200} />
      <TextArea label={t('itsm.descriptionNoPersonal')} value={description} onChange={setDescription} maxLength={4000} />
      <SelectField label={t('itsm.impact')} value={impact} onChange={setImpact} options={INCIDENT_LEVELS} text={enumValue} />
      <SelectField label={t('itsm.urgency')} value={urgency} onChange={setUrgency} options={INCIDENT_LEVELS} text={enumValue} />
      <p className="muted" role="status">{t('incidents.priorityWillBe')} <strong>{previewPriority(impact, urgency)}</strong> {t('incidents.derived')}</p>
      <TextArea label={t('incidents.assetIds')} value={assets} onChange={setAssets} />
      <TextField label={t('incidents.reportedByUser')} value={requester} onChange={setRequester} />
    </FormCard>
  );
}

type Pending = 'hold' | 'resolve' | 'reopen' | 'priority' | undefined;

function IncidentDetail({ id, onClose, onChanged }: DetailProps) {
  const { t, action: actionLabel, enumValue } = useI18n();
  const { api } = useSession();
  const incidents = incidentApi(api);
  const detail = useAsync<{ incident: Incident; trail: AuditEntry[] | undefined }>(async () => {
    const incident = await incidents.retrieve(id);
    return { incident, trail: await ifAllowed(incidents.auditLog(id)) };
  }, [id]);
  const [pending, setPending] = useState<Pending>();
  const [reason, setReason] = useState('');
  const [code, setCode] = useState('');
  const [notes, setNotes] = useState('');
  const [impact, setImpact] = useState<IncidentImpact>('MEDIUM');
  const [urgency, setUrgency] = useState<IncidentImpact>('MEDIUM');

  const incident = detail.data?.incident;
  const isOpen = incident !== undefined && OPEN.includes(incident.status);

  const { run, busy, error } = useAction(() => { detail.reload(); onChanged(); });
  /** Moves the item on: once it is done, the step that was open and what was typed in it go away. */
  const finish = (action: () => Promise<unknown>) => run(async () => {
    await action();
    setPending(undefined);
    setReason('');
    setCode('');
    setNotes('');
  });

  function begin(next: Pending) {
    setPending(next);
    if (next === 'priority' && incident) {
      setImpact(incident.impact);
      setUrgency(incident.urgency);
    }
  }

  function submitPending() {
    if (!incident) return;
    if (pending === 'hold') void finish(() => incidents.hold(id, reason.trim()));
    else if (pending === 'reopen') void finish(() => incidents.reopen(id, reason.trim()));
    else if (pending === 'resolve') void finish(() => incidents.resolve(id, code.trim(), notes.trim()));
    else if (pending === 'priority') {
      void finish(() => incidents.update(id, {
        title: incident.title, description: incident.description, impact, urgency,
        affectedAssetIds: incident.affectedAssetIds, relatedChangeIds: incident.relatedChangeIds,
      }));
    }
  }

  const pendingReady = pending === 'resolve' ? filled(code, notes) : pending === 'priority' || filled(reason);

  return (
    <DetailPanel label={t('incidents.detail')} title={incident?.title ?? t('incidents.one')} error={detail.error ?? error} onClose={onClose}>
      {incident && (
        <>
          <p>
            <StatusBadge status={incident.priority} /> <StatusBadge status={incident.status} />
            {incident.reopenCount > 0 && <span className="muted"> {t(incident.reopenCount === 1 ? 'itsm.reopenedOnce' : 'itsm.reopenedTimes', { count: incident.reopenCount })}</span>}
          </p>
          <p><Sla label={t('incidents.response')} sla={incident.response} /> <Sla label={t('itsm.resolution')} sla={incident.resolution} /></p>
          <p>{incident.description}</p>
          <dl>
            <dt>{t('itsm.impactUrgency')}</dt><dd>{enumValue(incident.impact)} / {enumValue(incident.urgency)}</dd>
            <dt>{t('itsm.reportedBy')}</dt><dd><code>{short(incident.requesterId)}</code></dd>
            <dt>{t('itsm.assignee')}</dt><dd>{incident.assigneeId ? <code>{short(incident.assigneeId)}</code> : t('itsm.unassigned')}</dd>
            <dt>{t('itsm.affectedAssets')}</dt><dd><Ids ids={incident.affectedAssetIds} /></dd>
            {incident.holdReason && <><dt>{t('incidents.onHoldBecause')}</dt><dd>{incident.holdReason}</dd></>}
            {incident.resolutionCode && <><dt>{t('itsm.resolution')}</dt><dd><code>{incident.resolutionCode}</code> - {incident.resolutionNotes}</dd></>}
          </dl>

          <div className="actions" aria-label={t('itsm.actions')}>
            {INCIDENT_ACTIONS[incident.status].map(({ action, label }) => (
              <button key={action} type="button" disabled={busy} onClick={() => void finish(() => incidents.control(id, action as IncidentAction))}>{actionLabel(label)}</button>
            ))}
            {incident.status === 'IN_PROGRESS' && <button type="button" disabled={busy} onClick={() => begin('hold')}>{t('incidents.putOnHold')}</button>}
            {(incident.status === 'ACKNOWLEDGED' || incident.status === 'IN_PROGRESS') && <button type="button" disabled={busy} onClick={() => begin('resolve')}>{t('itsm.resolve')}</button>}
            {incident.status === 'RESOLVED' && <button type="button" disabled={busy} onClick={() => begin('reopen')}>{t('itsm.reopen')}</button>}
            {isOpen && <button type="button" disabled={busy} onClick={() => begin('priority')}>{t('incidents.changeImpact')}</button>}
          </div>

          {pending && (
            <StepForm label={t('incidents.action')} ready={pendingReady} busy={busy} onSubmit={submitPending} onCancel={() => setPending(undefined)}>
              {(pending === 'hold' || pending === 'reopen') && (
                <TextField label={pending === 'hold' ? t('incidents.whyOnHold') : t('itsm.whyReopened')} value={reason} onChange={setReason} maxLength={500} />
              )}
              {pending === 'resolve' && (
                <>
                  <TextField label={t('incidents.resolutionCode')} value={code} onChange={setCode} maxLength={100} />
                  <TextArea label={t('incidents.resolutionNotes')} value={notes} onChange={setNotes} maxLength={4000} />
                </>
              )}
              {pending === 'priority' && (
                <>
                  <SelectField label={t('itsm.impact')} value={impact} onChange={setImpact} options={INCIDENT_LEVELS} text={enumValue} />
                  <SelectField label={t('itsm.urgency')} value={urgency} onChange={setUrgency} options={INCIDENT_LEVELS} text={enumValue} />
                  <p className="muted" role="status">{t('itsm.priorityWouldBecome')} <strong>{previewPriority(impact, urgency)}</strong>.</p>
                </>
              )}
            </StepForm>
          )}

          {isOpen && <AssignForm busy={busy} onAssign={(userId) => run(() => incidents.assign(id, userId))} />}

          <Comments comments={incident.comments} open={incident.status !== 'CLOSED' && incident.status !== 'CANCELLED'} busy={busy} internalToo onComment={(text, internal) => run(() => incidents.comment(id, text, internal))} />

          {detail.data?.trail && <AuditTrail entries={detail.data.trail} />}
        </>
      )}
    </DetailPanel>
  );
}
