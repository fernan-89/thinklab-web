import { useState } from 'react';
import type { Page } from '../api/client';
import { licenseApi } from '../api/services';
import { LICENSE_LEVELS, LICENSE_UNITS, POLICY_STATUSES, type AuditEntry, type License, type LicenseLevel, type LicenseUnit, type UsageReport } from '../api/types';
import { useSession } from '../auth/session';
import { AuditTrail, DetailPanel, DetailTable, PauseOrResume, type DetailProps } from '../components/Detail';
import { StatusBadge } from '../components/Feedback';
import { filled, FormCard, SelectField, TextField, type CreateProps } from '../components/Form';
import { allOf, RegisterPage } from '../components/RegisterPage';
import { VendorField } from '../components/VendorField';
import { when } from '../format';
import { useI18n, type Translate } from '../i18n';
import { useAction } from '../useAction';
import { useAsync } from '../useAsync';

/** How many seats are left, in words: negative is seats too many. */
function seatsLeft(license: License, t: Translate): string {
  if (license.available === undefined) return '-';
  if (license.available < 0) return t('licences.tooMany', { count: -license.available });
  return t('licences.left', { count: license.available });
}

export function LicensesPage() {
  const { t, enumValue, status } = useI18n();
  const { api } = useSession();
  const licenses = licenseApi(api);
  return (
    <RegisterPage
      title={t('nav.licenses')}
      intro={t('licences.intro')}
      summary={{
        load: () => licenses.list({}),
        tiles: (all) => {
          const count = (level: LicenseLevel) => all?.filter((license) => license.level === level).length;
          return [
            [t('licences.overLimit'), count('OVER_LIMIT')], [t('licences.nearLimit'), count('NEAR_LIMIT')], ['OK', count('OK')],
            [t('licences.noCountYet'), count('NO_DATA')], [t('ops.paused'), count('PAUSED')], [t('common.total'), all?.length],
          ];
        },
      }}
      load={(filter: Parameters<typeof licenses.list>[0]) => allOf(licenses.list(filter))}
      filters={[
        { name: 'level', label: t('ops.level'), any: t('capacity.anyLevel'), options: LICENSE_LEVELS, text: status },
        { name: 'unit', label: t('licences.unit'), any: t('licences.anyUnit'), options: LICENSE_UNITS, text: enumValue },
        { name: 'status', label: t('common.status'), any: t('ops.activePaused'), options: POLICY_STATUSES, text: enumValue },
      ]}
      table={t('licences.licences')}
      empty={t('licences.noLicences')}
      columns={[
        { head: t('licences.product'), cell: (license) => license.product },
        { head: t('licences.unit'), cell: (license) => enumValue(license.unit) },
        { head: t('ops.level'), cell: (license) => <><StatusBadge status={license.level} />{license.stale && <span className="stale-note"> {t('licences.noRecentCount')}</span>}</> },
        { head: t('licences.inUse'), cell: (license) => license.lastInUse === undefined ? <span className="muted">-</span> : t('licences.ofEntitled', { used: license.lastInUse, entitled: license.entitled }) },
        { head: t('licences.seats'), cell: (license) => seatsLeft(license, t) },
      ]}
      create={{ label: t('licences.new'), form: (props) => <NewLicenseForm {...props} /> }}
      detail={(props) => <LicenseDetail key={props.id} {...props} />}
    />
  );
}

function NewLicenseForm({ onCreated, onCancel }: CreateProps<License>) {
  const { t, enumValue } = useI18n();
  const { api } = useSession();
  const [product, setProduct] = useState('');
  const [unit, setUnit] = useState<LicenseUnit>('USER');
  const [entitled, setEntitled] = useState('');
  const [warn, setWarn] = useState('90');
  const [reportEvery, setReportEvery] = useState('24');
  const [vendorId, setVendorId] = useState('');

  const create = async () => onCreated(await licenseApi(api).create({
    product: product.trim(), unit, entitled: Number(entitled), warnPercent: Number(warn), reportEveryHours: Number(reportEvery), vendorId: vendorId || undefined,
  }));

  return (
    <FormCard label={t('licences.new')} submitLabel={t('licences.create')} ready={filled(product, entitled, warn, reportEvery)} onSubmit={create} onCancel={onCancel}>
      <TextField label={t('licences.product')} value={product} onChange={setProduct} maxLength={80} />
      <SelectField label={t('licences.aSeatIsOne')} value={unit} onChange={setUnit} options={LICENSE_UNITS} text={enumValue} />
      <TextField label={t('licences.seatsBought')} value={entitled} onChange={setEntitled} inputMode="numeric" />
      <TextField label={t('licences.warnInput')} value={warn} onChange={setWarn} inputMode="numeric" />
      <TextField label={t('capacity.reportsInput')} value={reportEvery} onChange={setReportEvery} inputMode="numeric" />
      <VendorField value={vendorId} onChange={setVendorId} />
    </FormCard>
  );
}

function LicenseDetail({ id, onClose, onChanged }: DetailProps) {
  const { t, locale, enumValue } = useI18n();
  const { api } = useSession();
  const licenses = licenseApi(api);
  const detail = useAsync<{ license: License; reports: Page<UsageReport>; trail: AuditEntry[] }>(async () => {
    const [license, reports, trail] = await Promise.all([licenses.retrieve(id), licenses.reports({ licenseId: id }), licenses.auditLog(id)]);
    return { license, reports, trail };
  }, [id]);
  const { run, busy, error } = useAction(() => { detail.reload(); onChanged(); });
  const license = detail.data?.license;

  return (
    <DetailPanel label={t('licences.detail')} title={license?.product ?? t('licences.fallback')} error={error ?? detail.error} onClose={onClose}>
      {license && (
        <>
          <p><StatusBadge status={license.level} /> <StatusBadge status={license.status} /></p>
          <dl>
            <dt>{t('licences.bought')}</dt><dd>{t('licences.boughtText', { seats: license.entitled, unit: enumValue(license.unit).toLowerCase(), warn: license.warnPercent })}</dd>
            {license.lastInUse !== undefined && <><dt>{t('licences.latestCount')}</dt><dd>{t('licences.latestText', { used: license.lastInUse, percent: license.usagePercent?.toFixed(1) ?? '', left: seatsLeft(license, t), when: when(license.lastMeasuredAt, locale) ?? '' })}{license.stale ? t('licences.stale') : ''}</dd></>}
            <dt>{t('capacity.reports')}</dt><dd>{t('licences.expectedEvery', { hours: license.reportEveryHours })}</dd>
          </dl>
          <div className="actions" aria-label={t('itsm.actions')}>
            <PauseOrResume status={license.status} busy={busy} onControl={(step) => void run(() => licenses.control(id, step))} />
          </div>
          <DetailTable title={t('licences.recentCounts')} page={detail.data?.reports} empty={t('licences.noCounts')} columns={[
            { head: t('licences.counted'), cell: (entry) => when(entry.measuredAt, locale) },
            { head: t('licences.inUse'), cell: (entry) => entry.inUse },
            { head: t('ops.by'), cell: (entry) => entry.reportedBy },
          ]} />
          <AuditTrail entries={detail.data?.trail} />
        </>
      )}
    </DetailPanel>
  );
}
