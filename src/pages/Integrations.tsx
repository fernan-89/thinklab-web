import { useState } from 'react';
import { connectorApi } from '../api/services';
import {
  CONNECTION_PROVIDERS, LINK_STATUSES, LINK_SUBJECT_TYPES,
  type AuditEntry, type Connection, type ConnectionCheck, type ConnectionProvider, type LinkStatus, type LinkSubjectType, type TicketLink,
} from '../api/types';
import { useSession } from '../auth/session';
import { AuditTrail, DetailPanel, type DetailProps } from '../components/Detail';
import { ProblemBanner, StatusBadge } from '../components/Feedback';
import { byName, filled, FormCard, SelectField, TextField, type CreateProps } from '../components/Form';
import { byId, ItemTable } from '../components/ItemTable';
import { SelectFilter } from '../components/SelectFilter';
import { LoadMore, Shown } from '../components/Shown';
import { when } from '../format';
import { useI18n } from '../i18n';
import { isId, short } from '../ids';
import { useAction } from '../useAction';
import { useAsync } from '../useAsync';
import { useList } from '../useList';
import { useSelectedItem } from '../useSelectedItem';

/** The ticket address comes from the provider: only an http(s) one becomes a link. */
const isWebUrl = (value: string | undefined): value is string => value !== undefined && /^https?:\/\//i.test(value);

export function IntegrationsPage() {
  const { t } = useI18n();
  const { api } = useSession();
  const connector = connectorApi(api);
  const connections = useAsync(() => connector.connections(), []);

  return (
    <section>
      <div className="page-head"><h1>{t('nav.integrations')}</h1></div>
      <p className="muted">{t('integrations.intro')}</p>
      <ConnectionsPanel connections={connections.data ?? []} loading={connections.loading} error={connections.error} onChanged={connections.reload} />
      <LinksPanel connections={connections.data ?? []} />
    </section>
  );
}

function ConnectionsPanel({ connections, loading, error, onChanged }: { connections: Connection[]; loading: boolean; error: Error | undefined; onChanged: () => void }) {
  const { t } = useI18n();
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useSelectedItem('connection');

  return (
    <>
      <div className="page-head">
        <h2>{t('integrations.connections')}</h2>
        <button type="button" className="primary" onClick={() => setCreating(true)} disabled={creating}>{t('integrations.newConnection')}</button>
      </div>
      {creating && (
        <NewConnectionForm
          onCancel={() => setCreating(false)}
          onCreated={(connection) => { setCreating(false); setSelectedId(connection.id); onChanged(); }}
        />
      )}
      <ProblemBanner error={error} />
      <div className="split">
        <ItemTable label={t('integrations.connections')} items={connections} empty={t('integrations.noConnections')} loading={loading} rowKey={byId} openId={selectedId} onOpen={setSelectedId} columns={[
          { head: t('common.name'), cell: (connection) => connection.name },
          { head: t('integrations.provider'), cell: (connection) => connection.provider },
          { head: t('integrations.address'), cell: (connection) => connection.baseUrl },
          { head: t('integrations.credentials'), cell: (connection) => connection.secretConfigured ? <span className="badge badge-ok">{t('integrations.set')}</span> : <span className="badge badge-failed">{t('integrations.notSet')}</span> },
          { head: t('common.status'), cell: (connection) => <StatusBadge status={connection.status} /> },
        ]} />
        {selectedId && (
          <ConnectionDetail key={selectedId} connection={connections.find((c) => c.id === selectedId)} onClose={() => setSelectedId(undefined)} onChanged={onChanged} />
        )}
      </div>
    </>
  );
}

function NewConnectionForm({ onCreated, onCancel }: CreateProps<Connection>) {
  const { t } = useI18n();
  const { api } = useSession();
  const [name, setName] = useState('');
  const [provider, setProvider] = useState<ConnectionProvider>('JIRA');
  const [baseUrl, setBaseUrl] = useState('');
  const [secretRef, setSecretRef] = useState('');
  const [webhookSecretRef, setWebhookSecretRef] = useState('');
  const [integrationActor, setIntegrationActor] = useState('');
  const [projectKey, setProjectKey] = useState('');
  const ready = filled(name, baseUrl, secretRef, webhookSecretRef, integrationActor) && (provider !== 'JIRA' || filled(projectKey));

  const create = async () => onCreated(await connectorApi(api).createConnection({
    name: name.trim(), provider, baseUrl: baseUrl.trim(), secretRef: secretRef.trim(), webhookSecretRef: webhookSecretRef.trim(),
    integrationActor: integrationActor.trim(), projectKey: provider === 'JIRA' ? projectKey.trim() : undefined,
  }));

  return (
    <FormCard label={t('integrations.newConnection')} submitLabel={t('integrations.register')} ready={ready} onSubmit={create} onCancel={onCancel}>
      <TextField label={t('common.name')} value={name} onChange={setName} maxLength={80} />
      <SelectField label={t('integrations.provider')} value={provider} onChange={setProvider} options={CONNECTION_PROVIDERS} />
      <TextField label={t('integrations.addressHttps')} value={baseUrl} onChange={setBaseUrl} maxLength={300} placeholder="https://acme.atlassian.net" />
      {provider === 'JIRA' && <TextField label={t('integrations.projectKey')} value={projectKey} onChange={(value) => setProjectKey(value.toUpperCase())} maxLength={20} placeholder="ITSM" />}
      <p className="muted small">{t('integrations.secretsNote')}</p>
      <TextField label={t('integrations.credentialsInput')} value={secretRef} onChange={setSecretRef} placeholder="JIRA_AUTH" />
      <TextField label={t('integrations.webhookVar')} value={webhookSecretRef} onChange={setWebhookSecretRef} placeholder="JIRA_HOOK" />
      <TextField label={t('integrations.accountInput')} value={integrationActor} onChange={setIntegrationActor} maxLength={200} />
    </FormCard>
  );
}

function ConnectionDetail({ connection, onClose, onChanged }: { connection: Connection | undefined; onClose: () => void; onChanged: () => void }) {
  const { t } = useI18n();
  const { api } = useSession();
  const connector = connectorApi(api);
  const id = connection?.id;
  const trail = useAsync<AuditEntry[]>(async () => (id ? connector.connectionAuditLog(id) : []), [id, connection?.status]);
  const [check, setCheck] = useState<ConnectionCheck>();
  const { run, busy, error } = useAction(onChanged);

  return (
    <DetailPanel label={t('integrations.connectionDetail')} title={connection?.name ?? t('integrations.connection')} error={error ?? trail.error} onClose={onClose}>
      {connection && (
        <>
          <p><StatusBadge status={connection.status} /> {connection.provider}{connection.projectKey ? ` / ${connection.projectKey}` : ''}</p>
          <dl>
            <dt>{t('integrations.address')}</dt><dd>{connection.baseUrl}</dd>
            <dt>{t('integrations.credentialsVar')}</dt><dd><code>{connection.secretRef}</code> {connection.secretConfigured ? t('integrations.isSet') : <strong>{t('integrations.notSetOnServer')}</strong>}</dd>
            <dt>{t('integrations.webhookVar')}</dt><dd><code>{connection.webhookSecretRef}</code> {connection.webhookSecretConfigured ? t('integrations.isSet') : <strong>{t('integrations.notSetOnServer')}</strong>}</dd>
            <dt>{t('integrations.account')}</dt><dd>{connection.integrationActor}</dd>
          </dl>
          <div className="actions" aria-label={t('itsm.actions')}>
            <button type="button" disabled={busy} onClick={() => void run(async () => setCheck(await connector.checkConnection(connection.id)))}>{t('integrations.check')}</button>
            {connection.status === 'ACTIVE'
              ? <button type="button" disabled={busy} onClick={() => void run(() => connector.switchConnection(connection.id, 'disable'))}>{t('integrations.disable')}</button>
              : <button type="button" disabled={busy} onClick={() => void run(() => connector.switchConnection(connection.id, 'enable'))}>{t('integrations.enable')}</button>}
          </div>
          {check && (
            <p role="status">
              {check.reachable ? t('integrations.providerAnswers') : t(check.problem ? 'integrations.notReachableWhy' : 'integrations.notReachable', { problem: check.problem ?? '' })}
            </p>
          )}
          <AuditTrail entries={trail.data} />
        </>
      )}
    </DetailPanel>
  );
}

function LinksPanel({ connections }: { connections: Connection[] }) {
  const { t, locale, enumValue } = useI18n();
  const { api } = useSession();
  const connector = connectorApi(api);
  const [connectionId, setConnectionId] = useState<string>();
  const [status, setStatus] = useState<LinkStatus>();
  const [linking, setLinking] = useState(false);
  const [selectedId, setSelectedId] = useSelectedItem();
  const list = useList(
    (part) => connector.links({ connectionId, status }, part),
    [connectionId, status],
  );

  return (
    <>
      <div className="page-head">
        <h2>{t('integrations.linkedTickets')}</h2>
        <button type="button" className="primary" onClick={() => setLinking(true)} disabled={linking || connections.length === 0}>{t('integrations.linkItem')}</button>
      </div>
      {linking && (
        <LinkForm
          connections={connections.filter((c) => c.status === 'ACTIVE')}
          onCancel={() => setLinking(false)}
          onDone={() => { setLinking(false); list.reload(); }}
          onAttempted={list.reload}
        />
      )}
      <div className="filters">
        <SelectFilter label={t('integrations.connection')} any={t('integrations.allConnections')} {...byName(connections)} value={connectionId} onChange={setConnectionId} />
        <SelectFilter label={t('integrations.linkStatus')} any={t('common.allStatuses')} options={LINK_STATUSES} text={enumValue} value={status} onChange={setStatus} />
        <Shown list={list} />
      </div>
      <ProblemBanner error={list.error} />
      <div className="split">
        <ItemTable label={t('integrations.linkedTickets')} items={list.data} empty={t('integrations.noLinks')} loading={list.loading} rowKey={byId} openId={selectedId} onOpen={setSelectedId} columns={[
          { head: t('integrations.item'), cell: (link) => `${link.subjectType.replace('_', ' ')} ${short(link.subjectId)}` },
          { head: t('integrations.connection'), cell: (link) => connections.find((connection) => connection.id === link.connectionId)?.name ?? short(link.connectionId) },
          { head: t('integrations.ticket'), cell: (link) => link.externalId ? (isWebUrl(link.externalUrl) ? <a href={link.externalUrl} target="_blank" rel="noreferrer noopener">{link.externalId}</a> : link.externalId) : <span className="muted">{t('integrations.noneYet')}</span> },
          { head: t('common.status'), cell: (link) => <StatusBadge status={link.status} /> },
          { head: t('integrations.lastSync'), cell: (link) => link.lastSyncedAt ? `${when(link.lastSyncedAt, locale)} (${t(link.lastDirection === 'INBOUND' ? 'integrations.fromProvider' : 'integrations.toProvider')})` : <span className="muted">{t('integrations.never')}</span> },
        ]} />
        {selectedId && <LinkDetail key={selectedId} id={selectedId} onClose={() => setSelectedId(undefined)} onChanged={list.reload} />}
      </div>
      <LoadMore list={list} />
    </>
  );
}

function LinkForm({ connections, onDone, onAttempted, onCancel }: { connections: Connection[]; onDone: () => void; onAttempted: () => void; onCancel: () => void }) {
  const { t, enumValue } = useI18n();
  const { api } = useSession();
  const [connectionId, setConnectionId] = useState(connections[0]?.id ?? '');
  const [subjectType, setSubjectType] = useState<LinkSubjectType>('INCIDENT');
  const [subjectId, setSubjectId] = useState('');

  const link = async () => {
    try {
      await connectorApi(api).link({ connectionId, subjectType, subjectId: subjectId.trim() });
    } catch (failure) {
      // A provider that refuses still leaves the link, FAILED and retryable: refresh the list behind the message that says why.
      onAttempted();
      throw failure;
    }
    onDone();
  };

  return (
    <FormCard
      label={t('integrations.linkItem')} title={t('integrations.linkItemToTicket')} submitLabel={t('integrations.createTicket')} busyLabel={t('integrations.linking')}
      ready={connectionId !== '' && isId(subjectId.trim())} onSubmit={link} onCancel={onCancel}
    >
      <SelectField label={t('integrations.connection')} value={connectionId} onChange={setConnectionId} {...byName(connections)} />
      <SelectField label={t('integrations.kindOfItem')} value={subjectType} onChange={setSubjectType} options={LINK_SUBJECT_TYPES} text={enumValue} />
      <TextField label={t('integrations.itemId')} value={subjectId} onChange={setSubjectId} />
      <p className="muted small">{t('integrations.sentWarning')}</p>
    </FormCard>
  );
}

function LinkDetail({ id, onClose, onChanged }: DetailProps) {
  const { t } = useI18n();
  const { api } = useSession();
  const connector = connectorApi(api);
  const detail = useAsync<{ link: TicketLink; trail: AuditEntry[] }>(async () => {
    const [link, trail] = await Promise.all([connector.linkById(id), connector.linkAuditLog(id)]);
    return { link, trail };
  }, [id]);
  const [confirming, setConfirming] = useState(false);
  const link = detail.data?.link;

  // The link records a refusal too (FAILED, or the error on a LINKED one): always read it again.
  const { run, busy, error } = useAction(() => { detail.reload(); onChanged(); });
  const finish = (action: () => Promise<unknown>) => run(async () => {
    await action();
    setConfirming(false);
  });

  return (
    <DetailPanel label={t('integrations.linkDetail')} title={link ? `${link.subjectType.replace('_', ' ')} ${short(link.subjectId)}` : t('integrations.link')} error={error ?? detail.error} onClose={onClose}>
      {link && (
        <>
          <p><StatusBadge status={link.status} /></p>
          <dl>
            <dt>{t('integrations.ticket')}</dt><dd>{link.externalId ?? <span className="muted">{t('integrations.notCreatedYet')}</span>}</dd>
            <dt>{t('integrations.lastPushed')}</dt><dd>{link.lastPushedStatus ?? <span className="muted">{t('itsm.none')}</span>}</dd>
            <dt>{t('integrations.commentsSent')}</dt><dd>{link.syncedComments}</dd>
            {link.lastError && <><dt>{t('integrations.lastProblem')}</dt><dd className="field-error">{link.lastError}</dd></>}
          </dl>
          {link.status !== 'DETACHED' && (
            <div className="actions" aria-label={t('itsm.actions')}>
              <button type="button" disabled={busy} onClick={() => void finish(() => connector.sync(id))}>{link.externalId ? t('integrations.syncNow') : t('integrations.retryCreate')}</button>
              {confirming ? (
                <>
                  <button type="button" className="danger" disabled={busy} onClick={() => void finish(() => connector.detach(id))}>{t('integrations.detachForGood')}</button>
                  <button type="button" onClick={() => setConfirming(false)}>{t('itsm.neverMind')}</button>
                </>
              ) : <button type="button" disabled={busy} onClick={() => setConfirming(true)}>{t('integrations.detach')}</button>}
            </div>
          )}
          <AuditTrail entries={detail.data?.trail} />
        </>
      )}
    </DetailPanel>
  );
}
