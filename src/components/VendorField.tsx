import { vendorApi } from '../api/services';
import { useSession } from '../auth/session';
import { useI18n } from '../i18n';
import { useAsync } from '../useAsync';
import { SelectField } from './Form';

/** Which vendor something was bought from, among the active ones, or none. */
export function VendorField({ value, onChange }: { value: string; onChange: (vendorId: string) => void }) {
  const { t } = useI18n();
  const { api } = useSession();
  const vendors = useAsync(() => vendorApi(api).vendors({ status: 'ACTIVE' }), []);
  const name = (id: string) => vendors.data?.find((vendor) => vendor.id === id)?.name ?? id;
  return <SelectField label={t('licences.vendorOptional')} value={value} onChange={onChange} options={vendors.data?.map((vendor) => vendor.id) ?? []} text={name} none={t('licences.none')} />;
}
