import { useState } from 'react';
import { REQUEST_ACTIONS, serviceRequestApi, type CatalogItemInput, type RequestAction } from '../api/services';
import {
  CATALOG_STATUSES, REQUEST_STATUSES,
  type AuditEntry, type CatalogField, type CatalogItem, type CatalogItemStatus, type RequestSla, type RequestStatus, type ServiceRequest,
} from '../api/types';
import { useSession } from '../auth/session';
import { AuditTrail, DetailPanel, type DetailProps } from '../components/Detail';
import { ProblemBanner, StatusBadge } from '../components/Feedback';
import { byName, CheckField, filled, FormCard, SelectField, TextArea, TextField } from '../components/Form';
import { byId, ItemTable } from '../components/ItemTable';
import { SelectFilter } from '../components/SelectFilter';
import { LoadMore, Shown } from '../components/Shown';
import { Assignee, AssignForm, Comments, StepForm } from '../components/Ticket';
import { ifAllowed } from '../errors';
import { when } from '../format';
import { useI18n } from '../i18n';
import { isId, short } from '../ids';
import { useAction } from '../useAction';
import { useAsync } from '../useAsync';
import { useList } from '../useList';
import { useSelectedItem } from '../useSelectedItem';

const OPEN: RequestStatus[] = ['SUBMITTED', 'PENDING_APPROVAL', 'APPROVED', 'IN_FULFILMENT'];
const OVER: RequestStatus[] = ['CLOSED', 'CANCELLED', 'REJECTED'];

const defaultFieldMessage = (kind: 'key' | 'label' | 'duplicate', line: number, key: string) =>
  kind === 'key'
    ? `Line ${line}: a key is a letter followed by up to 39 letters, digits or underscores.`
    : kind === 'label'
      ? `Line ${line}: a question needs a label.`
      : `Line ${line}: the key "${key}" is already used.`;

/**
 * The questions of an item typed one per line as {@code key | label | required}; the third part is optional ("required" or "optional",
 * optional by default). Anything the service would refuse is reported here by line.
 */
export function parseFields(text: string, message: (kind: 'key' | 'label' | 'duplicate', line: number, key: string) => string = defaultFieldMessage): { fields?: CatalogField[]; error?: string } {
  const fields: CatalogField[] = [];
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  for (const [index, line] of lines.entries()) {
    const [key = '', label = '', flag = ''] = line.split('|').map((part) => part.trim());
    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(key)) return { error: message('key', index + 1, key) };
    if (label === '') return { error: message('label', index + 1, key) };
    if (fields.some((field) => field.key === key)) return { error: message('duplicate', index + 1, key) };
    fields.push({ key, label, required: flag.toLowerCase() === 'required' });
  }
  return { fields };
}

export const fieldsToText = (fields: CatalogField[]) => fields.map((field) => `${field.key} | ${field.label} | ${field.required ? 'required' : 'optional'}`).join('\n');

function Sla({ sla }: { sla?: RequestSla }) {
  const { t, locale } = useI18n();
  if (!sla) return null;
  return <span className="sla" title={t('requests.fulfilmentDue', { when: new Date(sla.dueAt).toLocaleString(locale) })}>{t('requests.fulfilment')} <StatusBadge status={sla.state} /></span>;
}

type Tab = 'requests' | 'catalog';

export function ServiceRequestsPage() {
  const { t } = useI18n();
  const [, setOpenId] = useSelectedItem();
  const [tab, setTab] = useState<Tab>('requests');
  const show = (next: Tab) => {
    if (next !== tab) setOpenId(undefined);
    setTab(next);
  };
  return (
    <section>
      <div className="page-head">
        <h1>{t('requests.title')}</h1>
      </div>
      <div className="tabs" role="tablist" aria-label={t('requests.title')}>
        <button type="button" role="tab" aria-selected={tab === 'requests'} className={tab === 'requests' ? 'primary' : undefined} onClick={() => show('requests')}>{t('nav.requests')}</button>
        <button type="button" role="tab" aria-selected={tab === 'catalog'} className={tab === 'catalog' ? 'primary' : undefined} onClick={() => show('catalog')}>{t('requests.catalog')}</button>
      </div>
      {tab === 'requests' ? <RequestsTab /> : <CatalogTab />}
    </section>
  );
}

// ---------------------------------------------------------------- requests

function RequestsTab() {
  const { t, locale, enumValue } = useI18n();
  const { api, session } = useSession();
  const requests = serviceRequestApi(api);
  const me = session?.executor ?? '';
  const [status, setStatus] = useState<RequestStatus>();
  const [openOnly, setOpenOnly] = useState(true);
  const [mine, setMine] = useState(false);
  const [selectedId, setSelectedId] = useSelectedItem();
  const [creating, setCreating] = useState(false);

  const list = useList(
    (part) => requests.list({ status, openOnly: openOnly && !status, assigneeId: mine && isId(me) ? me : undefined }, part),
    [status, openOnly, mine, me],
  );

  return (
    <>
      <div className="page-head">
        <p className="muted">{t('requests.intro')}</p>
        <button type="button" className="primary" onClick={() => setCreating(true)} disabled={creating}>{t('requests.new')}</button>
      </div>
      {creating && (
        <NewRequestForm
          me={me}
          onCancel={() => setCreating(false)}
          onCreated={(request) => { setCreating(false); setSelectedId(request.id); list.reload(); }}
        />
      )}
      <div className="filters">
        <SelectFilter label={t('common.status')} any={t('common.allStatuses')} options={REQUEST_STATUSES} text={enumValue} value={status} onChange={setStatus} />
        <CheckField label={t('itsm.openOnly')} checked={openOnly && !status} onChange={setOpenOnly} disabled={status !== undefined} />
        <CheckField label={t('itsm.assignedToMe')} checked={mine} onChange={setMine} disabled={!isId(me)} />
        <Shown list={list} />
      </div>
      <ProblemBanner error={list.error} />
      <div className="split">
        <ItemTable label={t('requests.title')} items={list.data} empty={t('requests.empty')} loading={list.loading} rowKey={byId} openId={selectedId} onOpen={setSelectedId} columns={[
          { head: t('requests.one'), cell: (request) => request.catalogItemName, aside: (request) => <code>{request.catalogItemCode}</code> },
          { head: t('common.status'), cell: (request) => <StatusBadge status={request.status} /> },
          { head: t('incidents.sla'), cell: (request) => <Sla sla={request.fulfilment} /> },
          { head: t('itsm.assignee'), cell: (request) => <Assignee id={request.assigneeId} /> },
          { head: t('itsm.opened'), cell: (request) => when(request.createdAt, locale) },
        ]} />
        {selectedId && <RequestDetail key={selectedId} id={selectedId} onClose={() => setSelectedId(undefined)} onChanged={list.reload} />}
      </div>
      <LoadMore list={list} />
    </>
  );
}

/** What is asked of the person who makes a request: the questions of its catalog item. */
function Questions({ fields, answers, onChange }: { fields: CatalogField[]; answers: Record<string, string>; onChange: (answers: Record<string, string>) => void }) {
  const { t } = useI18n();
  return (
    <>
      {fields.map((field) => (
        <TextField key={field.key} label={`${field.label}${field.required ? '' : t('requests.optionalSuffix')}`} value={answers[field.key] ?? ''} onChange={(value) => onChange({ ...answers, [field.key]: value })} maxLength={500} />
      ))}
    </>
  );
}

const answered = (fields: CatalogField[], answers: Record<string, string>) => fields.every((field) => !field.required || filled(answers[field.key] ?? ''));

/** The answers to send: trimmed, without the empty ones and those of another item. */
const given = (fields: CatalogField[], answers: Record<string, string>) =>
  Object.fromEntries(fields.map((field) => [field.key, (answers[field.key] ?? '').trim()]).filter(([, value]) => value !== ''));

function NewRequestForm({ me, onCreated, onCancel }: { me: string; onCreated: (request: ServiceRequest) => void; onCancel: () => void }) {
  const { t } = useI18n();
  const { api } = useSession();
  const requests = serviceRequestApi(api);
  const catalog = useAsync(() => requests.catalog.list('PUBLISHED'), []);
  const [itemId, setItemId] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [requester, setRequester] = useState(isId(me) ? me : '');
  const item = catalog.data?.find((candidate) => candidate.id === itemId);
  const ready = item !== undefined && answered(item.fields, answers) && isId(requester.trim());

  const create = async () => onCreated(await requests.create({ catalogItemId: itemId, answers: given(item?.fields ?? [], answers), requesterId: requester.trim() }));

  return (
    <FormCard label={t('requests.new')} submitLabel={t('requests.send')} busyLabel={t('common.sending')} ready={ready} onSubmit={create} onCancel={onCancel}>
      <ProblemBanner error={catalog.error} />
      <SelectField label={t('requests.whatNeed')} value={itemId} onChange={(id) => { setItemId(id); setAnswers({}); }} {...byName(catalog.data)} none={t('requests.chooseCatalog')} />
      {item && (
        <>
          <p className="muted">
            {t(item.approvalPolicyId ? 'requests.needsApproval' : 'requests.noApproval', { hours: item.fulfilmentTargetHours })}
            {item.description ? ` ${item.description}` : ''}
          </p>
          <Questions fields={item.fields} answers={answers} onChange={setAnswers} />
        </>
      )}
      <TextField label={t('requests.forUser')} value={requester} onChange={setRequester} />
    </FormCard>
  );
}

type Pending = 'fulfil' | 'approve' | 'reject' | 'return' | undefined;

function RequestDetail({ id, onClose, onChanged }: DetailProps) {
  const { t, action: actionLabel } = useI18n();
  const { api } = useSession();
  const requests = serviceRequestApi(api);
  const detail = useAsync<{ request: ServiceRequest; trail: AuditEntry[] | undefined }>(async () => {
    const request = await requests.retrieve(id);
    return { request, trail: await ifAllowed(requests.auditLog(id)) };
  }, [id]);
  const [pending, setPending] = useState<Pending>();
  const [text, setText] = useState('');
  const [resubmitting, setResubmitting] = useState(false);

  const request = detail.data?.request;

  const { run, busy, error } = useAction(() => { detail.reload(); onChanged(); });
  /** Moves the item on: once it is done, the step that was open and what was typed in it go away. */
  const finish = (action: () => Promise<unknown>) => run(async () => {
    await action();
    setPending(undefined);
    setText('');
  });

  function submitPending() {
    if (pending === 'fulfil') void finish(() => requests.fulfil(id, text.trim()));
    else if (pending === 'approve') void finish(() => requests.decide(id, 'APPROVE', text.trim()));
    else if (pending === 'reject') void finish(() => requests.decide(id, 'REJECT', text.trim()));
    else if (pending === 'return') void finish(() => requests.decide(id, 'RETURN', text.trim()));
  }

  return (
    <DetailPanel label={t('requests.detail')} title={request?.catalogItemName ?? t('requests.one')} error={detail.error ?? error} onClose={onClose}>
      {request && (
        <>
          <p><StatusBadge status={request.status} /> <Sla sla={request.fulfilment} /></p>
          {request.status === 'RETURNED' && request.returnReason && (
            <div className="banner" role="status"><strong>{t('itsm.sentBack')}</strong> {request.returnReason}</div>
          )}
          <dl>
            <dt>{t('requests.item')}</dt><dd><code>{request.catalogItemCode}</code></dd>
            <dt>{t('requests.for')}</dt><dd><code>{short(request.requesterId)}</code></dd>
            <dt>{t('itsm.assignee')}</dt><dd>{request.assigneeId ? <code>{short(request.assigneeId)}</code> : t('itsm.unassigned')}</dd>
            {Object.entries(request.answers).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}
            {request.fulfilmentNotes && <><dt>{t('requests.delivered')}</dt><dd>{request.fulfilmentNotes}</dd></>}
          </dl>

          <div className="actions" aria-label={t('itsm.actions')}>
            {request.status === 'PENDING_APPROVAL' && (
              <>
                <button type="button" disabled={busy} onClick={() => setPending('approve')}>{t('requests.approve')}</button>
                <button type="button" disabled={busy} onClick={() => setPending('reject')}>{t('requests.reject')}</button>
                <button type="button" disabled={busy} onClick={() => setPending('return')}>{t('kb.returnForChanges')}</button>
              </>
            )}
            {REQUEST_ACTIONS[request.status].map(({ action, label }) => (
              <button key={action} type="button" disabled={busy} onClick={() => void finish(() => requests.control(id, action as RequestAction))}>{actionLabel(label)}</button>
            ))}
            {request.status === 'IN_FULFILMENT' && <button type="button" disabled={busy} onClick={() => setPending('fulfil')}>{t('requests.fulfil')}</button>}
            {request.status === 'RETURNED' && <button type="button" disabled={busy} onClick={() => setResubmitting(true)}>{t('requests.editResubmit')}</button>}
          </div>

          {resubmitting && request.status === 'RETURNED' && (
            <ResubmitForm
              request={request}
              onCancel={() => setResubmitting(false)}
              onDone={() => { setResubmitting(false); detail.reload(); onChanged(); }}
            />
          )}

          {pending && (
            <StepForm
              label={t('requests.action')} ready={pending === 'approve' || pending === 'reject' || filled(text)} busy={busy} onSubmit={submitPending} onCancel={() => setPending(undefined)}
              submitLabel={pending === 'fulfil' ? t('requests.fulfil') : pending === 'approve' ? t('requests.approve') : pending === 'return' ? t('common.return') : t('requests.reject')}
            >
              <TextArea label={pending === 'fulfil' ? t('requests.whatDelivered') : pending === 'return' ? t('requests.whatFix') : t('requests.commentOptional')} value={text} onChange={setText} maxLength={pending === 'fulfil' ? 4000 : 500} />
            </StepForm>
          )}

          {OPEN.includes(request.status) && <AssignForm busy={busy} onAssign={(userId) => run(() => requests.assign(id, userId))} />}

          <Comments comments={request.comments} open={!OVER.includes(request.status)} busy={busy} internalToo onComment={(comment, internal) => run(() => requests.comment(id, comment, internal))} />

          {detail.data?.trail && <AuditTrail entries={detail.data.trail} />}
        </>
      )}
    </DetailPanel>
  );
}

// ---------------------------------------------------------------- catalog

function CatalogTab() {
  const { t, enumValue, action } = useI18n();
  const { api } = useSession();
  const requests = serviceRequestApi(api);
  const [status, setStatus] = useState<CatalogItemStatus>();
  const [editing, setEditing] = useState<CatalogItem | 'new'>();
  const list = useAsync(() => requests.catalog.list(status), [status]);

  const { run, busy, error } = useAction(() => list.reload());
  const control = (item: CatalogItem, step: 'publish' | 'retire') => run(() => requests.catalog.control(item.id, step));

  return (
    <>
      <div className="page-head">
        <p className="muted">{t('requests.catalogIntro')}</p>
        <button type="button" className="primary" onClick={() => setEditing('new')} disabled={editing !== undefined}>{t('requests.newItem')}</button>
      </div>
      {editing && (
        <CatalogForm
          item={editing === 'new' ? undefined : editing}
          onCancel={() => setEditing(undefined)}
          onSaved={() => { setEditing(undefined); list.reload(); }}
        />
      )}
      <div className="filters">
        <SelectFilter label={t('requests.catalogStatus')} any={t('common.allStatuses')} options={CATALOG_STATUSES} text={enumValue} value={status} onChange={setStatus} />
        <span className="muted">{list.loading ? t('common.loading') : t('common.shown', { count: list.data?.length ?? 0 })}</span>
      </div>
      <ProblemBanner error={list.error ?? error} />
      <ItemTable label={t('requests.catalog')} items={list.data} empty={t('requests.catalogEmpty')} loading={list.loading} rowKey={byId} columns={[
        { head: t('requests.item'), cell: (item) => <>{item.name}{item.category ? <span className="muted"> - {item.category}</span> : null}</> },
        { head: t('requests.code'), cell: (item) => <code>{item.code}</code> },
        { head: t('common.status'), cell: (item) => <StatusBadge status={item.status} /> },
        { head: t('requests.target'), cell: (item) => `${item.fulfilmentTargetHours} h` },
        { head: t('requests.approval'), cell: (item) => item.approvalPolicyId ? <code>{short(item.approvalPolicyId)}</code> : <span className="muted">{t('itsm.none')}</span> },
        { className: 'actions', cell: (item) => (
          <>
            {item.status === 'DRAFT' && <button type="button" disabled={busy || editing !== undefined} onClick={() => setEditing(item)}>{t('common.edit')} {item.code}</button>}
            {item.status === 'DRAFT' && <button type="button" disabled={busy} onClick={() => void control(item, 'publish')}>{action('Publish')} {item.code}</button>}
            {item.status === 'PUBLISHED' && <button type="button" disabled={busy} onClick={() => void control(item, 'retire')}>{action('Retire')} {item.code}</button>}
          </>
        ) },
      ]} />
    </>
  );
}

function CatalogForm({ item, onSaved, onCancel }: { item?: CatalogItem; onSaved: () => void; onCancel: () => void }) {
  const { t } = useI18n();
  const { api } = useSession();
  const requests = serviceRequestApi(api);
  const [code, setCode] = useState(item?.code ?? '');
  const [name, setName] = useState(item?.name ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  const [category, setCategory] = useState(item?.category ?? '');
  const [hours, setHours] = useState(String(item?.fulfilmentTargetHours ?? 72));
  const [policy, setPolicy] = useState(item?.approvalPolicyId ?? '');
  const [fields, setFields] = useState(item ? fieldsToText(item.fields) : '');
  const target = Number(hours);
  const ready = name.trim() !== '' && (item !== undefined || /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/.test(code.trim()))
    && Number.isInteger(target) && target >= 1 && target <= 2160 && (policy.trim() === '' || isId(policy.trim()));

  const parsed = parseFields(fields, (kind, line, key) => t(kind === 'key' ? 'requests.fieldKey' : kind === 'label' ? 'requests.fieldLabel' : 'requests.fieldDuplicate', { line, key }));

  async function save() {
    const body: CatalogItemInput = {
      name: name.trim(), description: description.trim() || undefined, category: category.trim() || undefined,
      fields: parsed.fields ?? [], fulfilmentTargetHours: target, approvalPolicyId: policy.trim() || undefined,
    };
    if (item) await requests.catalog.update(item.id, body);
    else await requests.catalog.create({ ...body, code: code.trim() });
    onSaved();
  }


  return (
    <FormCard
      label={item ? t('requests.editItemAria') : t('requests.newItem')} title={item ? t('requests.editItem', { code: item.code }) : t('requests.newItem')} submitLabel={t('common.save')}
      ready={ready} check={() => parsed.error} onSubmit={save} onCancel={onCancel}
    >
      {!item && <TextField label={t('requests.codeInput')} value={code} onChange={setCode} maxLength={40} />}
      <TextField label={t('common.name')} value={name} onChange={setName} maxLength={160} />
      <TextArea label={t('common.description')} value={description} onChange={setDescription} maxLength={2000} />
      <TextField label={t('common.category')} value={category} onChange={setCategory} maxLength={60} />
      <TextField label={t('requests.targetInput')} value={hours} onChange={setHours} inputMode="numeric" />
      <TextField label={t('requests.policyInput')} value={policy} onChange={setPolicy} />
      <TextArea label={t('requests.questionsInput')} value={fields} onChange={setFields} />
    </FormCard>
  );
}

/** A returned request: the questions of its item, answered again (starting from what was said before), then a new approval starts. */
function ResubmitForm({ request, onDone, onCancel }: { request: ServiceRequest; onDone: () => void; onCancel: () => void }) {
  const { t } = useI18n();
  const { api } = useSession();
  const requests = serviceRequestApi(api);
  const item = useAsync(() => requests.catalog.retrieve(request.catalogItemId), [request.catalogItemId]);
  const [answers, setAnswers] = useState<Record<string, string>>(request.answers);
  const { run, busy, error } = useAction();
  const fields = item.data?.fields ?? [];

  const send = () => void run(async () => {
    await requests.resubmit(request.id, given(fields, answers));
    onDone();
  });

  return (
    <StepForm label={t('requests.resubmitAria')} submitLabel={busy ? t('common.sending') : t('requests.resubmit')} ready={item.data !== undefined && answered(fields, answers)} busy={busy} onSubmit={send} onCancel={onCancel}>
      <ProblemBanner error={item.error ?? error} />
      <Questions fields={fields} answers={answers} onChange={setAnswers} />
      <p className="muted">{t('requests.resubmitNote')}</p>
    </StepForm>
  );
}
