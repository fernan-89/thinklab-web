import { useState, type FormEvent } from 'react';
import type { Page } from '../api/client';
import { ipamApi } from '../api/services';
import { SUBNET_LEVELS, SUBNET_STATUSES, type AuditEntry, type IpAllocation, type Subnet, type SubnetLevel, type SubnetStatus } from '../api/types';
import { useSession } from '../auth/session';
import { Empty, ProblemBanner, StatusBadge } from '../components/Feedback';
import { AndMore } from '../components/Shown';
import { useAsync } from '../useAsync';
import { useI18n } from '../i18n';

function toError(failure: unknown): Error {
  return failure instanceof Error ? failure : new Error(String(failure));
}

export function NetworkPage() {
  const { t, enumValue, status: statusLabel } = useI18n();
  const { api } = useSession();
  const ipam = ipamApi(api);
  const [levelFilter, setLevelFilter] = useState<SubnetLevel | ''>('');
  const [statusFilter, setStatusFilter] = useState<SubnetStatus | ''>('');
  const [selectedId, setSelectedId] = useState<string>();
  const [creating, setCreating] = useState(false);

  const everything = useAsync(() => ipam.subnets({}), []);
  const list = useAsync(() => ipam.subnets({ level: levelFilter || undefined, status: statusFilter || undefined }), [levelFilter, statusFilter]);
  const reloadAll = () => { list.reload(); everything.reload(); };
  const count = (level: SubnetLevel) => everything.data?.filter((subnet) => subnet.level === level).length;

  return (
    <section>
      <div className="page-head">
        <h1>{t('nav.network')}</h1>
        <button type="button" className="primary" onClick={() => setCreating(true)} disabled={creating}>{t('network.newSubnet')}</button>
      </div>
      <p className="muted">{t('network.intro')}</p>
      <div className="tiles" aria-label={t('ops.summary')}>
        {([[t('network.full'), count('FULL')], [t('network.nearlyFull'), count('NEAR_FULL')], ['OK', count('OK')], [t('network.retired'), count('RETIRED')], [t('common.total'), everything.data?.length]] as const).map(([label, value]) => (
          <div key={label} className="tile"><span className="n">{value ?? '-'}</span><span className="l">{label}</span></div>
        ))}
      </div>
      <ProblemBanner error={everything.error} />
      {creating && <NewSubnetForm onCancel={() => setCreating(false)} onCreated={(subnet) => { setCreating(false); setSelectedId(subnet.id); reloadAll(); }} />}
      <div className="filters">
        <select aria-label={t('ops.level')} value={levelFilter} onChange={(e) => setLevelFilter(e.target.value as SubnetLevel | '')}>
          <option value="">{t('capacity.anyLevel')}</option>
          {SUBNET_LEVELS.map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}
        </select>
        <select aria-label={t('common.status')} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as SubnetStatus | '')}>
          <option value="">{t('network.activeRetired')}</option>
          {SUBNET_STATUSES.map((value) => <option key={value} value={value}>{enumValue(value)}</option>)}
        </select>
        <span className="muted">{list.loading ? t('common.loading') : t('common.shown', { count: list.data?.length ?? 0 })}</span>
      </div>
      <ProblemBanner error={list.error} />
      <div className="split">
        {list.data?.length === 0 && !list.loading ? <Empty>{t('network.noSubnets')}</Empty> : (
          <table aria-label={t('network.subnets')}>
            <thead><tr><th>{t('network.subnet')}</th><th>{t('network.range')}</th><th>VLAN</th><th>{t('ops.level')}</th><th>{t('capacity.used')}</th><th>{t('network.free')}</th></tr></thead>
            <tbody>
              {list.data?.map((subnet) => (
                <tr key={subnet.id} className={subnet.id === selectedId ? 'selected' : undefined}>
                  <td><button type="button" className="link" onClick={() => setSelectedId(subnet.id)}>{subnet.name}</button></td>
                  <td><code>{subnet.cidr}</code></td>
                  <td>{subnet.vlan ?? <span className="muted">-</span>}</td>
                  <td><StatusBadge status={subnet.level} /></td>
                  <td>{t('common.of', { part: subnet.used, whole: subnet.usable })}</td>
                  <td>{subnet.free}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {selectedId && <SubnetDetail key={selectedId} id={selectedId} onClose={() => setSelectedId(undefined)} onChanged={reloadAll} />}
      </div>
    </section>
  );
}

function NewSubnetForm({ onCreated, onCancel }: { onCreated: (subnet: Subnet) => void; onCancel: () => void }) {
  const { t } = useI18n();
  const { api } = useSession();
  const [name, setName] = useState('');
  const [cidr, setCidr] = useState('');
  const [vlan, setVlan] = useState('');
  const [warn, setWarn] = useState('80');
  const [error, setError] = useState<Error>();
  const [busy, setBusy] = useState(false);
  const ready = name.trim() !== '' && cidr.trim() !== '' && warn.trim() !== '';

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(undefined);
    try {
      onCreated(await ipamApi(api).createSubnet({ name: name.trim(), cidr: cidr.trim(), vlan: vlan.trim() ? Number(vlan) : undefined, warnPercent: Number(warn) }));
    } catch (failure) {
      setError(toError(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card form" aria-label={t('network.newSubnet')} onSubmit={submit}>
      <h2>{t('network.newSubnet')}</h2>
      <label>{t('common.name')}<input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></label>
      <label>{t('network.rangeInput')}<input value={cidr} placeholder="10.20.0.0/24" maxLength={18} onChange={(e) => setCidr(e.target.value)} /></label>
      <label>{t('network.vlanInput')}<input inputMode="numeric" value={vlan} onChange={(e) => setVlan(e.target.value)} /></label>
      <label>{t('network.nearlyFullInput')}<input inputMode="numeric" value={warn} onChange={(e) => setWarn(e.target.value)} /></label>
      <ProblemBanner error={error} />
      <div className="actions">
        <button type="submit" className="primary" disabled={!ready || busy}>{busy ? t('common.saving') : t('network.create')}</button>
        <button type="button" onClick={onCancel}>{t('common.cancel')}</button>
      </div>
    </form>
  );
}

function SubnetDetail({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { t, locale } = useI18n();
  const { api } = useSession();
  const ipam = ipamApi(api);
  const detail = useAsync<{ subnet: Subnet; allocations: Page<IpAllocation>; trail: AuditEntry[] }>(async () => {
    const [subnet, allocations, trail] = await Promise.all([ipam.subnet(id), ipam.allocations({ subnetId: id }), ipam.subnetAuditLog(id)]);
    return { subnet, allocations, trail };
  }, [id]);
  const [ip, setIp] = useState('');
  const [hostname, setHostname] = useState('');
  const [actionError, setActionError] = useState<Error>();
  const [busy, setBusy] = useState(false);
  const subnet = detail.data?.subnet;

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setActionError(undefined);
    try {
      await action();
    } catch (failure) {
      setActionError(toError(failure));
    } finally {
      setBusy(false);
      detail.reload();
      onChanged();
    }
  }

  return (
    <aside className="detail" aria-label={t('network.detail')}>
      <div className="detail-head">
        <h2>{subnet?.name ?? t('network.subnet')}</h2>
        <button type="button" className="link" onClick={onClose}>{t('common.close')}</button>
      </div>
      <ProblemBanner error={actionError ?? detail.error} />
      {subnet && (
        <>
          <p><StatusBadge status={subnet.level} /> <StatusBadge status={subnet.status} /></p>
          <dl>
            <dt>{t('network.range')}</dt><dd><code>{subnet.cidr}</code> ({t('network.rangeText', { network: subnet.network, broadcast: subnet.broadcast, vlan: subnet.vlan ? `, VLAN ${subnet.vlan}` : '' })})</dd>
            <dt>{t('network.use')}</dt><dd>{t('network.useText', { used: subnet.used, usable: subnet.usable, free: subnet.free, percent: subnet.usedPercent !== undefined ? ` (${subnet.usedPercent.toFixed(1)}%)` : '', warn: subnet.warnPercent })}</dd>
          </dl>
          <div className="actions" aria-label={t('itsm.actions')}>
            {subnet.status === 'ACTIVE'
              ? <button type="button" disabled={busy} onClick={() => void run(() => ipam.controlSubnet(id, 'retire'))}>{t('network.retire')}</button>
              : <button type="button" disabled={busy} onClick={() => void run(() => ipam.controlSubnet(id, 'reactivate'))}>{t('network.reactivate')}</button>}
          </div>
          {subnet.status === 'ACTIVE' && (
            <form className="form" aria-label={t('network.allocate')} onSubmit={(event) => {
              event.preventDefault();
              void run(async () => {
                await ipam.allocate({ subnetId: id, ip: ip.trim() || undefined, hostname: hostname.trim() || undefined });
                setIp('');
                setHostname('');
              });
            }}>
              <label>{t('network.addressInput')}<input value={ip} maxLength={15} onChange={(e) => setIp(e.target.value)} /></label>
              <label>{t('network.hostInput')}<input value={hostname} maxLength={253} onChange={(e) => setHostname(e.target.value)} /></label>
              <button type="submit" disabled={busy}>{t('network.allocate')}</button>
            </form>
          )}
          <h3>{t('network.addresses')}</h3>
          {detail.data?.allocations.items.length === 0 ? <Empty>{t('network.noAddresses')}</Empty> : (
            <table aria-label={t('network.addresses')}>
              <thead><tr><th>{t('integrations.address')}</th><th>{t('network.host')}</th><th>{t('common.status')}</th><th /></tr></thead>
              <tbody>
                {detail.data?.allocations.items.map((allocation) => (
                  <tr key={allocation.id}>
                    <td><code>{allocation.ip}</code></td>
                    <td>{allocation.hostname ?? <span className="muted">-</span>}</td>
                    <td><StatusBadge status={allocation.status} /></td>
                    <td>{allocation.status === 'ALLOCATED' && <button type="button" disabled={busy} onClick={() => void run(() => ipam.release(allocation.id))}>{t('network.release')}</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <AndMore page={detail.data?.allocations} />
          <h3>{t('itsm.history')}</h3>
          <ol className="audit">
            {detail.data?.trail.map((entry) => (
              <li key={`${entry.occurredAt}-${entry.action}`}>
                <strong>{entry.action}</strong> {t('common.by', { executor: entry.executor })}
                <div className="muted small">{new Date(entry.occurredAt).toLocaleString(locale)}{entry.detail ? ` - ${entry.detail}` : ''}</div>
              </li>
            ))}
          </ol>
        </>
      )}
    </aside>
  );
}
