import { useState } from 'react';
import type { Page } from '../api/client';
import { cloudCostApi } from '../api/services';
import {
  CLOUD_PROVIDERS, COST_CURRENCIES, COST_LEVELS, POLICY_STATUSES,
  type AuditEntry, type CloudAccount, type CloudProvider, type CostCurrency, type CostLevel, type CostReport,
} from '../api/types';
import { useSession } from '../auth/session';
import { AuditTrail, DetailPanel, DetailTable, PauseOrResume, type DetailProps } from '../components/Detail';
import { StatusBadge } from '../components/Feedback';
import { filled, FormCard, SelectField, TextField, type CreateProps } from '../components/Form';
import { allOf, RegisterPage } from '../components/RegisterPage';
import { VendorField } from '../components/VendorField';
import { when } from '../format';
import { useI18n } from '../i18n';
import { useAction } from '../useAction';
import { useAsync } from '../useAsync';

/** An amount in the account's own currency, always with two decimals: amounts are never converted. */
const money = (amount: number, currency: CostCurrency) => `${amount.toFixed(2)} ${currency}`;

export function CloudCostsPage() {
  const { t, enumValue, status } = useI18n();
  const { api } = useSession();
  const accounts = cloudCostApi(api);
  return (
    <RegisterPage
      title={t('nav.cloudCosts')}
      intro={t('cloudcosts.intro')}
      summary={{
        load: () => accounts.list({}),
        tiles: (all) => {
          const count = (level: CostLevel) => all?.filter((account) => account.level === level).length;
          return [
            [t('cloudcosts.overBudget'), count('OVER_BUDGET')], [t('cloudcosts.nearBudget'), count('NEAR_BUDGET')],
            ['OK', count('OK')], [t('cloudcosts.nothingThisMonth'), count('NO_DATA')], [t('ops.paused'), count('PAUSED')],
            [t('common.total'), all?.length],
          ];
        },
      }}
      load={(filter: Parameters<typeof accounts.list>[0]) => allOf(accounts.list(filter))}
      filters={[
        { name: 'level', label: t('ops.level'), any: t('capacity.anyLevel'), options: COST_LEVELS, text: status },
        { name: 'provider', label: t('integrations.provider'), any: t('cloudcosts.anyProvider'), options: CLOUD_PROVIDERS },
        { name: 'currency', label: t('procurement.currency'), any: t('procurement.anyCurrency'), options: COST_CURRENCIES },
        { name: 'status', label: t('common.status'), any: t('ops.activePaused'), options: POLICY_STATUSES, text: enumValue },
      ]}
      table={t('cloudcosts.accounts')}
      empty={t('cloudcosts.noAccounts')}
      columns={[
        { head: t('cloudcosts.account'), cell: (account) => account.name },
        { head: t('integrations.provider'), cell: (account) => account.provider },
        { head: t('ops.level'), cell: (account) => <><StatusBadge status={account.level} />{account.stale && <span className="stale-note"> {t('cloudcosts.noRecentReport')}</span>}</> },
        { head: t('cloudcosts.spent'), cell: (account) => account.spent === undefined ? <span className="muted">-</span> : t('cloudcosts.ofBudget', { spent: money(account.spent, account.currency), budget: account.monthlyBudget.toFixed(2) }) },
        { head: t('cloudcosts.headingTo'), cell: (account) => account.projected === undefined ? <span className="muted">-</span> : money(account.projected, account.currency) },
      ]}
      create={{ label: t('cloudcosts.newAccount'), form: (props) => <NewAccountForm {...props} /> }}
      detail={(props) => <AccountDetail key={props.id} {...props} />}
    />
  );
}

function NewAccountForm({ onCreated, onCancel }: CreateProps<CloudAccount>) {
  const { t } = useI18n();
  const { api } = useSession();
  const [name, setName] = useState('');
  const [provider, setProvider] = useState<CloudProvider>('AWS');
  const [externalId, setExternalId] = useState('');
  const [currency, setCurrency] = useState<CostCurrency>('USD');
  const [budget, setBudget] = useState('');
  const [warn, setWarn] = useState('80');
  const [reportEvery, setReportEvery] = useState('24');
  const [vendorId, setVendorId] = useState('');

  const create = async () => onCreated(await cloudCostApi(api).create({
    name: name.trim(), provider, externalId: externalId.trim(), currency, monthlyBudget: Number(budget), warnPercent: Number(warn),
    reportEveryHours: Number(reportEvery), vendorId: vendorId || undefined,
  }));

  return (
    <FormCard label={t('cloudcosts.newAccount')} title={t('cloudcosts.newCloudAccount')} submitLabel={t('cloudcosts.create')} ready={filled(name, externalId, budget, warn, reportEvery)} onSubmit={create} onCancel={onCancel}>
      <TextField label={t('common.name')} value={name} onChange={setName} maxLength={80} />
      <SelectField label={t('integrations.provider')} value={provider} onChange={setProvider} options={CLOUD_PROVIDERS} />
      <TextField label={t('cloudcosts.accountId')} value={externalId} onChange={setExternalId} maxLength={64} />
      <SelectField label={t('cloudcosts.currencyInput')} value={currency} onChange={setCurrency} options={COST_CURRENCIES} />
      <TextField label={t('cloudcosts.budgetInput')} value={budget} onChange={setBudget} inputMode="decimal" />
      <TextField label={t('cloudcosts.warnInput')} value={warn} onChange={setWarn} inputMode="numeric" />
      <TextField label={t('capacity.reportsInput')} value={reportEvery} onChange={setReportEvery} inputMode="numeric" />
      <VendorField value={vendorId} onChange={setVendorId} />
    </FormCard>
  );
}

function AccountDetail({ id, onClose, onChanged }: DetailProps) {
  const { t, locale } = useI18n();
  const { api } = useSession();
  const accounts = cloudCostApi(api);
  const detail = useAsync<{ account: CloudAccount; reports: Page<CostReport>; trail: AuditEntry[] }>(async () => {
    const [account, reports, trail] = await Promise.all([accounts.retrieve(id), accounts.reports({ accountId: id }), accounts.auditLog(id)]);
    return { account, reports, trail };
  }, [id]);
  const { run, busy, error } = useAction(() => { detail.reload(); onChanged(); });
  const account = detail.data?.account;

  return (
    <DetailPanel label={t('cloudcosts.detail')} title={account?.name ?? t('cloudcosts.account')} error={error ?? detail.error} onClose={onClose}>
      {account && (
        <>
          <p><StatusBadge status={account.level} /> <StatusBadge status={account.status} /></p>
          <dl>
            <dt>{t('cloudcosts.account')}</dt><dd>{account.provider} {account.externalId}</dd>
            <dt>{t('cloudcosts.budget')}</dt><dd>{t('cloudcosts.budgetText', { budget: money(account.monthlyBudget, account.currency), warn: account.warnPercent })}</dd>
            {account.spent !== undefined && <><dt>{account.month}</dt><dd>{t('cloudcosts.spentText', { spent: money(account.spent, account.currency), percent: account.usedPercent?.toFixed(1) ?? '', projected: money(account.projected ?? 0, account.currency) })}</dd></>}
            <dt>{t('capacity.reports')}</dt><dd>{t('licences.expectedEvery', { hours: account.reportEveryHours })}{account.lastReportedAt ? t('cloudcosts.lastAt', { when: when(account.lastReportedAt, locale) ?? '' }) : ''}{account.stale ? t('licences.stale') : ''}</dd>
          </dl>
          <div className="actions" aria-label={t('itsm.actions')}>
            <PauseOrResume status={account.status} busy={busy} onControl={(step) => void run(() => accounts.control(id, step))} />
          </div>
          <DetailTable title={t('cloudcosts.recentDays')} page={detail.data?.reports} empty={t('cloudcosts.noCosts')} columns={[
            { head: t('cloudcosts.day'), cell: (report) => report.day },
            { head: t('cloudcosts.cost'), cell: (report) => money(report.amount, account.currency) },
            { head: t('ops.by'), cell: (report) => report.reportedBy },
          ]}>
            <p className="muted small">{t('cloudcosts.correction')}</p>
          </DetailTable>
          <AuditTrail entries={detail.data?.trail} />
        </>
      )}
    </DetailPanel>
  );
}
