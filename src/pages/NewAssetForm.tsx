import { useState } from 'react';
import { assetApi } from '../api/services';
import { ASSET_CATEGORIES, type Asset, type AssetCategory } from '../api/types';
import { useSession } from '../auth/session';
import { filled, FormCard, SelectField, TextField, type CreateProps } from '../components/Form';
import { useI18n } from '../i18n';

interface Row {
  id: number;
  key: string;
  value: string;
}

/**
 * Registers an asset. The form only does the checks the API would reject trivially (required fields, duplicate specification
 * keys); everything else - the tenant's JSON Schema for the category, duplicate serial numbers - is the API's call, and its answer
 * (including the list of schema violations) is shown as it comes back.
 */
export function NewAssetForm({ onCreated, onCancel }: CreateProps<Asset>) {
  const { t } = useI18n();
  const { api } = useSession();
  const [name, setName] = useState('');
  const [category, setCategory] = useState<AssetCategory | ''>('');
  const [serialNumber, setSerialNumber] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [nextId, setNextId] = useState(1);

  const keys = rows.map((row) => row.key.trim());
  const duplicateKey = keys.some((key, index) => key !== '' && keys.indexOf(key) !== index);
  const emptyKey = rows.some((row) => row.key.trim() === '' && row.value.trim() !== '');
  const ready = filled(name, category, serialNumber) && !duplicateKey && !emptyKey;

  function updateRow(id: number, patch: Partial<Row>) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  const create = async () => {
    if (!category) return;
    const specifications = Object.fromEntries(rows.filter((row) => row.key.trim() !== '').map((row) => [row.key.trim(), row.value]));
    onCreated(await assetApi(api).create({ name: name.trim(), category, serialNumber: serialNumber.trim(), specifications }));
  };

  return (
    <FormCard label={t('assetForm.title')} submitLabel={t('assetForm.register')} busyLabel={t('assetForm.registering')} ready={ready} onSubmit={create} onCancel={onCancel}>
      <TextField label={t('common.name')} value={name} onChange={setName} maxLength={160} />
      <SelectField label={t('common.category')} value={category} onChange={setCategory} options={ASSET_CATEGORIES} none={t('common.choose')} />
      <TextField label={t('assetForm.serialNumber')} value={serialNumber} onChange={setSerialNumber} maxLength={120} />

      <fieldset>
        <legend>{t('assets.specifications')}</legend>
        {rows.map((row) => (
          <div className="spec-row" key={row.id}>
            <input aria-label={t('assetForm.specName')} placeholder={t('assetForm.specNamePlaceholder')} value={row.key} onChange={(e) => updateRow(row.id, { key: e.target.value })} />
            <input aria-label={t('assetForm.specValue')} placeholder={t('assetForm.specValuePlaceholder')} value={row.value} onChange={(e) => updateRow(row.id, { value: e.target.value })} />
            <button type="button" className="link" onClick={() => setRows((current) => current.filter((r) => r.id !== row.id))}>{t('common.remove')}</button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => {
            setRows((current) => [...current, { id: nextId, key: '', value: '' }]);
            setNextId((id) => id + 1);
          }}
        >
          {t('assetForm.addSpec')}
        </button>
        {duplicateKey && <p className="field-error">{t('assetForm.duplicateSpec')}</p>}
        {emptyKey && <p className="field-error">{t('assetForm.emptySpecName')}</p>}
      </fieldset>
    </FormCard>
  );
}
