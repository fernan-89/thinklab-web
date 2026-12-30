import { useState } from 'react';
import { ASSET_ACTIONS, assetApi } from '../api/services';
import { ASSET_CATEGORIES, ASSET_STATUSES, type Asset, type AssetCategory, type AssetStatus, type AuditEntry } from '../api/types';
import { useSession } from '../auth/session';
import { AuditTrail, DetailPanel, type DetailProps } from '../components/Detail';
import { ProblemBanner, StatusBadge } from '../components/Feedback';
import { byId, ItemTable } from '../components/ItemTable';
import { SelectFilter } from '../components/SelectFilter';
import { LoadMore, Shown } from '../components/Shown';
import { useI18n } from '../i18n';
import { useAction } from '../useAction';
import { useAsync } from '../useAsync';
import { useList } from '../useList';
import { useSelectedItem } from '../useSelectedItem';
import { useSettled } from '../useSettled';
import { NewAssetForm } from './NewAssetForm';

export function AssetsPage() {
  const { t, status: statusLabel } = useI18n();
  const { api } = useSession();
  const assets = assetApi(api);
  const [status, setStatus] = useState<AssetStatus>();
  const [category, setCategory] = useState<AssetCategory>();
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useSelectedItem();
  const [creating, setCreating] = useState(false);

  const search = useSettled(query.trim());
  const list = useList((part) => assets.list({ status, category, search: search || undefined }, part), [status, category, search]);

  return (
    <section>
      <div className="page-head">
        <h1>{t('nav.assets')}</h1>
        <button type="button" className="primary" onClick={() => setCreating(true)} disabled={creating}>{t('assets.new')}</button>
      </div>
      {creating && (
        <NewAssetForm
          onCancel={() => setCreating(false)}
          onCreated={(asset) => {
            setCreating(false);
            setSelectedId(asset.id);
            list.reload();
          }}
        />
      )}
      <div className="filters">
        <input type="search" aria-label={t('assets.searchLabel')} placeholder={t('assets.searchPlaceholder')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <SelectFilter label={t('common.status')} any={t('common.allStatuses')} options={ASSET_STATUSES} text={statusLabel} value={status} onChange={setStatus} />
        <SelectFilter label={t('common.category')} any={t('common.allCategories')} options={ASSET_CATEGORIES} value={category} onChange={setCategory} />
        <Shown list={list} />
      </div>

      <ProblemBanner error={list.error} />

      <div className="split">
        <ItemTable label={t('nav.assets')} items={list.data} empty={t('assets.empty')} loading={list.loading} rowKey={byId} openId={selectedId} onOpen={setSelectedId} columns={[
          { head: t('common.name'), cell: (asset) => asset.name },
          { head: t('common.category'), cell: (asset) => asset.category },
          { head: t('assets.col.serial'), cell: (asset) => <code>{asset.serialNumber}</code> },
          { head: t('common.status'), cell: (asset) => <StatusBadge status={asset.status} /> },
        ]} />
        {selectedId && (
          <AssetDetail key={selectedId} id={selectedId} onClose={() => setSelectedId(undefined)} onChanged={list.reload} />
        )}
      </div>
      <LoadMore list={list} />
    </section>
  );
}

function AssetDetail({ id, onClose, onChanged }: DetailProps) {
  const { t, status: statusLabel, action: actionLabel } = useI18n();
  const { api } = useSession();
  const assets = assetApi(api);
  const detail = useAsync<{ asset: Asset; audit: AuditEntry[] }>(
    async () => ({ asset: await assets.retrieve(id), audit: await assets.auditLog(id) }),
    [id],
  );
  const { run, busy, error } = useAction(() => { detail.reload(); onChanged(); });

  const asset = detail.data?.asset;
  const specifications = Object.entries(asset?.specifications ?? {});
  return (
    <DetailPanel label={t('assets.detail')} title={asset?.name ?? t('assets.detailFallback')} error={detail.error ?? error} onClose={onClose}>
      {asset && (
        <>
          <dl>
            <dt>{t('common.status')}</dt><dd><StatusBadge status={asset.status} /></dd>
            <dt>{t('common.category')}</dt><dd>{asset.category}</dd>
            <dt>{t('assets.col.serial')}</dt><dd><code>{asset.serialNumber}</code></dd>
            <dt>Id</dt><dd><code>{asset.id}</code></dd>
          </dl>
          {specifications.length > 0 && (
            <>
              <h3>{t('assets.specifications')}</h3>
              <dl>
                {specifications.map(([key, value]) => (
                  <div key={key}><dt>{key}</dt><dd>{value}</dd></div>
                ))}
              </dl>
            </>
          )}
          <div className="actions">
            {ASSET_ACTIONS[asset.status].map(({ action, label }) => (
              <button key={action} type="button" disabled={busy} onClick={() => void run(() => assets.control(id, action))}>{actionLabel(label)}</button>
            ))}
          </div>
          <AuditTrail title={t('assets.auditLog')} entries={detail.data?.audit} more={({ fromStatus, toStatus }) => (
            fromStatus && toStatus && fromStatus !== toStatus && t('assets.audit.fromTo', { from: statusLabel(fromStatus), to: statusLabel(toStatus) })
          )} />
        </>
      )}
    </DetailPanel>
  );
}
