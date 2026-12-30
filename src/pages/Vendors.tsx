import { useState } from 'react';
import { vendorApi } from '../api/services';
import {
  AGREEMENT_KINDS, AGREEMENT_STANDINGS, VENDOR_CATEGORIES,
  type Agreement, type AgreementKind, type AgreementStanding, type AuditEntry, type Vendor, type VendorCategory,
} from '../api/types';
import { useSession } from '../auth/session';
import { AuditTrail, DetailPanel, PauseOrResume, type DetailProps } from '../components/Detail';
import { ProblemBanner, StatusBadge } from '../components/Feedback';
import { filled, FormCard, SelectField, TextField, type CreateProps } from '../components/Form';
import { byId, ItemTable } from '../components/ItemTable';
import { allOf, RegisterPage } from '../components/RegisterPage';
import { useI18n, type Translate } from '../i18n';
import { useAction } from '../useAction';
import { useAsync, type AsyncState } from '../useAsync';

/** What the days to the end say, in words a person can read. */
function timeLeft(agreement: Agreement, t: Translate): string {
  if (agreement.daysToEnd === undefined) return '-';
  if (agreement.daysToEnd < 0) return t('vendors.endedAgo', { days: -agreement.daysToEnd });
  if (agreement.daysToEnd === 0) return t('vendors.endsToday');
  return t('vendors.daysLeft', { days: agreement.daysToEnd });
}

export function VendorsPage() {
  const { t, status, enumValue } = useI18n();
  const { api } = useSession();
  const registry = vendorApi(api);
  const vendors = useAsync(() => registry.vendors({}), []);
  const [creatingVendor, setCreatingVendor] = useState(false);
  const vendorName = (id: string) => vendors.data?.find((vendor) => vendor.id === id)?.name ?? id;
  const active = vendors.data?.filter((vendor) => vendor.status === 'ACTIVE') ?? [];
  return (
    <RegisterPage
      title={t('nav.vendors')}
      intro={t('vendors.intro')}
      summary={{
        load: () => registry.agreements({}),
        tiles: (all) => {
          const count = (standing: AgreementStanding) => all?.filter((agreement) => agreement.standing === standing).length;
          return [
            [t('vendors.expiring'), count('EXPIRING')], [t('vendors.expired'), count('EXPIRED')], [t('vendors.inForce'), count('IN_FORCE')],
            [t('vendors.notStarted'), count('NOT_STARTED')], [t('vendors.paused'), count('PAUSED')], [t('common.total'), all?.length],
          ];
        },
      }}
      load={(filter: Parameters<typeof registry.agreements>[0]) => allOf(registry.agreements(filter))}
      filters={[
        { name: 'standing', label: t('vendors.standing'), any: t('vendors.anyStanding'), options: AGREEMENT_STANDINGS, text: status },
        { name: 'kind', label: t('ops.kind'), any: t('vendors.anyKind'), options: AGREEMENT_KINDS, text: enumValue },
        { name: 'vendorId', label: t('vendors.vendor'), any: t('vendors.anyVendor'), options: vendors.data?.map((vendor) => vendor.id) ?? [], text: vendorName },
      ]}
      table={t('vendors.agreements')}
      empty={t('vendors.noAgreements')}
      columns={[
        { head: t('vendors.reference'), cell: (agreement) => agreement.reference },
        { head: t('vendors.vendor'), cell: (agreement) => vendorName(agreement.vendorId) },
        { head: t('ops.kind'), cell: (agreement) => enumValue(agreement.kind) },
        { head: t('vendors.standing'), cell: (agreement) => <StatusBadge status={agreement.standing} /> },
        { head: t('vendors.ends'), cell: (agreement) => agreement.endsOn },
        { head: t('vendors.timeLeft'), cell: (agreement) => timeLeft(agreement, t) },
      ]}
      create={{ label: t('vendors.newAgreement'), disabled: active.length === 0, form: (props) => <NewAgreementForm vendors={active} {...props} /> }}
      detail={(props) => <AgreementDetail key={props.id} vendorName={vendorName} {...props} />}
      actions={<button type="button" onClick={() => setCreatingVendor(true)} disabled={creatingVendor}>{t('vendors.newVendor')}</button>}
      aboveList={
        <>
          {creatingVendor && <NewVendorForm onCancel={() => setCreatingVendor(false)} onCreated={() => { setCreatingVendor(false); vendors.reload(); }} />}
          <h2>{t('vendors.agreements')}</h2>
        </>
      }
    >
      <VendorList vendors={vendors} />
    </RegisterPage>
  );
}

function VendorList({ vendors }: { vendors: AsyncState<Vendor[]> }) {
  const { t, enumValue } = useI18n();
  const { api } = useSession();
  const { run, busy, error } = useAction(vendors.reload);
  const toggle = (vendor: Vendor) => run(() => vendorApi(api).controlVendor(vendor.id, vendor.status === 'ACTIVE' ? 'deactivate' : 'activate'));
  return (
    <>
      <h2>{t('nav.vendors')}</h2>
      <ProblemBanner error={error ?? vendors.error} />
      <ItemTable label={t('nav.vendors')} items={vendors.data} empty={t('vendors.noVendors')} loading={vendors.loading} rowKey={byId} columns={[
        { head: t('vendors.vendor'), cell: (vendor) => vendor.name },
        { head: t('common.category'), cell: (vendor) => enumValue(vendor.category) },
        { head: t('common.status'), cell: (vendor) => <StatusBadge status={vendor.status} /> },
        { cell: (vendor) => <button type="button" disabled={busy} onClick={() => void toggle(vendor)}>{t(vendor.status === 'ACTIVE' ? 'vendors.deactivate' : 'vendors.activate')}</button> },
      ]} />
    </>
  );
}

function NewVendorForm({ onCreated, onCancel }: { onCreated: () => void; onCancel: () => void }) {
  const { t, enumValue } = useI18n();
  const { api } = useSession();
  const [name, setName] = useState('');
  const [category, setCategory] = useState<VendorCategory>('HARDWARE');

  const create = async () => {
    await vendorApi(api).createVendor({ name: name.trim(), category });
    onCreated();
  };

  return (
    <FormCard label={t('vendors.newVendor')} submitLabel={t('vendors.createVendor')} ready={filled(name)} onSubmit={create} onCancel={onCancel}>
      <TextField label={t('common.name')} value={name} onChange={setName} maxLength={80} />
      <SelectField label={t('common.category')} value={category} onChange={setCategory} options={VENDOR_CATEGORIES} text={enumValue} />
      <p className="muted">{t('vendors.onlyCompany')}</p>
    </FormCard>
  );
}

function NewAgreementForm({ vendors, onCreated, onCancel }: CreateProps<Agreement> & { vendors: readonly Vendor[] }) {
  const { t, enumValue } = useI18n();
  const { api } = useSession();
  const [vendorId, setVendorId] = useState(vendors[0]?.id ?? '');
  const [kind, setKind] = useState<AgreementKind>('CONTRACT');
  const [reference, setReference] = useState('');
  const [assetId, setAssetId] = useState('');
  const [startsOn, setStartsOn] = useState('');
  const [endsOn, setEndsOn] = useState('');
  const [noticeDays, setNoticeDays] = useState('30');
  const [autoRenew, setAutoRenew] = useState(false);
  const ready = vendorId !== '' && reference.trim() !== '' && startsOn !== '' && endsOn !== '' && noticeDays.trim() !== '';

  const create = async () => onCreated(await vendorApi(api).createAgreement({
    vendorId, kind, reference: reference.trim(), assetId: assetId.trim() || undefined, startsOn, endsOn, noticeDays: Number(noticeDays), autoRenew,
  }));

  return (
    <FormCard label={t('vendors.newAgreement')} submitLabel={t('vendors.createAgreement')} ready={ready} onSubmit={create} onCancel={onCancel}>
      <SelectField label={t('vendors.vendor')} value={vendorId} onChange={setVendorId} options={vendors.map((vendor) => vendor.id)} text={(id) => vendors.find((vendor) => vendor.id === id)?.name ?? id} />
      <SelectField label={t('ops.kind')} value={kind} onChange={setKind} options={AGREEMENT_KINDS} text={enumValue} />
      <TextField label={t('vendors.referenceInput')} value={reference} onChange={setReference} maxLength={40} />
      <TextField label={t('vendors.assetOptional')} value={assetId} onChange={setAssetId} />
      <TextField label={t('vendors.firstDay')} value={startsOn} onChange={setStartsOn} type="date" />
      <TextField label={t('vendors.lastDay')} value={endsOn} onChange={setEndsOn} type="date" />
      <TextField label={t('vendors.noticeInput')} value={noticeDays} onChange={setNoticeDays} inputMode="numeric" />
      <label className="check"><input type="checkbox" checked={autoRenew} onChange={(e) => setAutoRenew(e.target.checked)} /> {t('vendors.renewsInput')}</label>
    </FormCard>
  );
}

function AgreementDetail({ id, vendorName, onClose, onChanged }: DetailProps & { vendorName: (id: string) => string }) {
  const { t, enumValue } = useI18n();
  const { api } = useSession();
  const registry = vendorApi(api);
  const detail = useAsync<{ agreement: Agreement; trail: AuditEntry[] }>(async () => {
    const [agreement, trail] = await Promise.all([registry.agreement(id), registry.agreementAuditLog(id)]);
    return { agreement, trail };
  }, [id]);
  const [newEnd, setNewEnd] = useState('');
  const { run, busy, error } = useAction(() => { detail.reload(); onChanged(); });
  const agreement = detail.data?.agreement;

  return (
    <DetailPanel label={t('vendors.detail')} title={agreement?.reference ?? t('vendors.agreementFallback')} error={error ?? detail.error} onClose={onClose}>
      {agreement && (
        <>
          <p><StatusBadge status={agreement.standing} /> <StatusBadge status={agreement.status} /></p>
          <dl>
            <dt>{t('vendors.vendor')}</dt><dd>{vendorName(agreement.vendorId)}</dd>
            <dt>{t('ops.kind')}</dt><dd>{enumValue(agreement.kind)}</dd>
            <dt>{t('vendors.inForce')}</dt><dd>{t('vendors.period', { from: agreement.startsOn, to: agreement.endsOn, left: timeLeft(agreement, t) })}</dd>
            <dt>{t('vendors.notice')}</dt><dd>{t('vendors.noticeText', { days: agreement.noticeDays })}{agreement.autoRenew ? t('vendors.autoRenewNote') : ''}</dd>
            {agreement.assetId && <><dt>{t('ops.asset')}</dt><dd><code>{agreement.assetId}</code></dd></>}
          </dl>
          <div className="actions" aria-label={t('itsm.actions')}>
            <PauseOrResume status={agreement.status} busy={busy} onControl={(step) => void run(() => registry.controlAgreement(id, step))} />
          </div>
          <form className="form" aria-label={t('vendors.renew')} onSubmit={(event) => {
            event.preventDefault();
            if (newEnd === '') return;
            void run(async () => {
              await registry.updateAgreement(id, {
                kind: agreement.kind, assetId: agreement.assetId, startsOn: agreement.startsOn, endsOn: newEnd, noticeDays: agreement.noticeDays, autoRenew: agreement.autoRenew,
              });
              setNewEnd('');
            });
          }}>
            <TextField label={t('vendors.renewNewLast')} value={newEnd} onChange={setNewEnd} type="date" />
            <button type="submit" disabled={busy || newEnd === ''}>{t('vendors.renew')}</button>
          </form>
          <AuditTrail entries={detail.data?.trail} />
        </>
      )}
    </DetailPanel>
  );
}
