import { useState } from 'react';
import type { Page } from '../api/client';
import { ipamApi } from '../api/services';
import { SUBNET_LEVELS, SUBNET_STATUSES, type AuditEntry, type IpAllocation, type Subnet, type SubnetLevel } from '../api/types';
import { useSession } from '../auth/session';
import { AuditTrail, DetailPanel, DetailTable, type DetailProps } from '../components/Detail';
import { StatusBadge } from '../components/Feedback';
import { filled, FormCard, optionalNumber, TextField, type CreateProps } from '../components/Form';
import { allOf, RegisterPage } from '../components/RegisterPage';
import { useI18n } from '../i18n';
import { useAction } from '../useAction';
import { useAsync } from '../useAsync';

export function NetworkPage() {
  const { t, enumValue, status } = useI18n();
  const { api } = useSession();
  const ipam = ipamApi(api);
  return (
    <RegisterPage
      title={t('nav.network')}
      intro={t('network.intro')}
      summary={{
        load: () => ipam.subnets({}),
        tiles: (all) => {
          const count = (level: SubnetLevel) => all?.filter((subnet) => subnet.level === level).length;
          return [
            [t('network.full'), count('FULL')], [t('network.nearlyFull'), count('NEAR_FULL')], ['OK', count('OK')],
            [t('network.retired'), count('RETIRED')], [t('common.total'), all?.length],
          ];
        },
      }}
      load={(filter: Parameters<typeof ipam.subnets>[0]) => allOf(ipam.subnets(filter))}
      filters={[
        { name: 'level', label: t('ops.level'), any: t('capacity.anyLevel'), options: SUBNET_LEVELS, text: status },
        { name: 'status', label: t('common.status'), any: t('network.activeRetired'), options: SUBNET_STATUSES, text: enumValue },
      ]}
      table={t('network.subnets')}
      empty={t('network.noSubnets')}
      columns={[
        { head: t('network.subnet'), cell: (subnet) => subnet.name },
        { head: t('network.range'), cell: (subnet) => <code>{subnet.cidr}</code> },
        { head: 'VLAN', cell: (subnet) => subnet.vlan ?? <span className="muted">-</span> },
        { head: t('ops.level'), cell: (subnet) => <StatusBadge status={subnet.level} /> },
        { head: t('capacity.used'), cell: (subnet) => t('common.of', { part: subnet.used, whole: subnet.usable }) },
        { head: t('network.free'), cell: (subnet) => subnet.free },
      ]}
      create={{ label: t('network.newSubnet'), form: (props) => <NewSubnetForm {...props} /> }}
      detail={(props) => <SubnetDetail key={props.id} {...props} />}
    />
  );
}

function NewSubnetForm({ onCreated, onCancel }: CreateProps<Subnet>) {
  const { t } = useI18n();
  const { api } = useSession();
  const [name, setName] = useState('');
  const [cidr, setCidr] = useState('');
  const [vlan, setVlan] = useState('');
  const [warn, setWarn] = useState('80');

  const create = async () => onCreated(await ipamApi(api).createSubnet({ name: name.trim(), cidr: cidr.trim(), vlan: optionalNumber(vlan), warnPercent: Number(warn) }));

  return (
    <FormCard label={t('network.newSubnet')} submitLabel={t('network.create')} ready={filled(name, cidr, warn)} onSubmit={create} onCancel={onCancel}>
      <TextField label={t('common.name')} value={name} onChange={setName} maxLength={80} />
      <TextField label={t('network.rangeInput')} value={cidr} onChange={setCidr} placeholder="10.20.0.0/24" maxLength={18} />
      <TextField label={t('network.vlanInput')} value={vlan} onChange={setVlan} inputMode="numeric" />
      <TextField label={t('network.nearlyFullInput')} value={warn} onChange={setWarn} inputMode="numeric" />
    </FormCard>
  );
}

function SubnetDetail({ id, onClose, onChanged }: DetailProps) {
  const { t } = useI18n();
  const { api } = useSession();
  const ipam = ipamApi(api);
  const detail = useAsync<{ subnet: Subnet; allocations: Page<IpAllocation>; trail: AuditEntry[] }>(async () => {
    const [subnet, allocations, trail] = await Promise.all([ipam.subnet(id), ipam.allocations({ subnetId: id }), ipam.subnetAuditLog(id)]);
    return { subnet, allocations, trail };
  }, [id]);
  const [ip, setIp] = useState('');
  const [hostname, setHostname] = useState('');
  const { run, busy, error } = useAction(() => { detail.reload(); onChanged(); });
  const subnet = detail.data?.subnet;

  return (
    <DetailPanel label={t('network.detail')} title={subnet?.name ?? t('network.subnet')} error={error ?? detail.error} onClose={onClose}>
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
              <TextField label={t('network.addressInput')} value={ip} onChange={setIp} maxLength={15} />
              <TextField label={t('network.hostInput')} value={hostname} onChange={setHostname} maxLength={253} />
              <button type="submit" disabled={busy}>{t('network.allocate')}</button>
            </form>
          )}
          <DetailTable title={t('network.addresses')} page={detail.data?.allocations} empty={t('network.noAddresses')} columns={[
            { head: t('integrations.address'), cell: (allocation) => <code>{allocation.ip}</code> },
            { head: t('network.host'), cell: (allocation) => allocation.hostname ?? <span className="muted">-</span> },
            { head: t('common.status'), cell: (allocation) => <StatusBadge status={allocation.status} /> },
            { cell: (allocation) => allocation.status === 'ALLOCATED' && <button type="button" disabled={busy} onClick={() => void run(() => ipam.release(allocation.id))}>{t('network.release')}</button> },
          ]} />
          <AuditTrail entries={detail.data?.trail} />
        </>
      )}
    </DetailPanel>
  );
}
