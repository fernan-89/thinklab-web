import { useState, type FormEvent } from 'react';
import type { Part } from '../api/client';
import { stockApi, type StockMovement } from '../api/services';
import { STOCK_STATUSES, type StockEntry, type StockItem, type StockStatus } from '../api/types';
import { useSession } from '../auth/session';
import { AuditTrail, DetailPanel, type DetailProps } from '../components/Detail';
import { ProblemBanner, StatusBadge } from '../components/Feedback';
import { filled, FormCard, TextField, type CreateProps } from '../components/Form';
import { byId, ItemTable } from '../components/ItemTable';
import { SelectFilter } from '../components/SelectFilter';
import { LoadMore, Shown } from '../components/Shown';
import { useI18n } from '../i18n';
import { useAction } from '../useAction';
import { useAsync } from '../useAsync';
import { everyPart, useList } from '../useList';
import { useSelectedItem } from '../useSelectedItem';

export function StockPage() {
  const { t, status: statusLabel } = useI18n();
  const { api } = useSession();
  const stock = stockApi(api);
  const [status, setStatus] = useState<StockStatus>();
  const [onlyLow, setOnlyLow] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useSelectedItem();
  const [creating, setCreating] = useState(false);

  const needle = query.trim().toLowerCase();
  const searching = needle !== '';
  // The search is made here, so it needs the whole list and not the part on the screen.
  const list = useList((part) => {
    const load = (which: Part) => (onlyLow ? stock.lowStock(which) : stock.list(status, which));
    return searching ? everyPart(load) : load(part);
  }, [status, onlyLow, searching]);
  const rows = (list.data ?? []).filter((item) => !needle || item.sku.toLowerCase().includes(needle) || item.name.toLowerCase().includes(needle));

  return (
    <section>
      <div className="page-head">
        <h1>{t('nav.stock')}</h1>
        <button type="button" className="primary" onClick={() => setCreating(true)} disabled={creating}>{t('stock.new')}</button>
      </div>
      <p className="muted">{t('stock.intro')}</p>
      {creating && (
        <NewStockItemForm
          onCancel={() => setCreating(false)}
          onCreated={(item) => {
            setCreating(false);
            setSelectedId(item.id);
            list.reload();
          }}
        />
      )}
      <div className="filters">
        <input type="search" aria-label={t('stock.searchLabel')} placeholder={t('stock.searchPlaceholder')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <SelectFilter label={t('common.status')} any={t('common.allStatuses')} options={STOCK_STATUSES} text={statusLabel} value={status} onChange={setStatus} disabled={onlyLow} />
        <label className="check">
          <input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} /> {t('stock.onlyLow')}
        </label>
        <Shown list={list} count={rows.length} newestFirst={false} />
      </div>

      <ProblemBanner error={list.error} />

      <div className="split">
        <ItemTable label={t('nav.stock')} items={list.data && rows} empty={t('stock.empty')} loading={list.loading} rowKey={byId} openId={selectedId} onOpen={setSelectedId} columns={[
          { head: 'SKU', cell: (item) => item.sku },
          { head: t('common.name'), cell: (item) => item.name },
          { head: t('stock.onHand'), cell: (item) => <>{item.onHand} {item.unit}{item.belowReorderLevel && item.status === 'ACTIVE' && <> <span className="badge badge-maintenance">{t('stock.low')}</span></>}</> },
          { head: t('stock.reorderAt'), cell: (item) => item.reorderLevel },
          { head: t('common.status'), cell: (item) => <StatusBadge status={item.status} /> },
        ]} />
        {selectedId && <StockDetail key={selectedId} id={selectedId} onClose={() => setSelectedId(undefined)} onChanged={list.reload} />}
      </div>
      <LoadMore list={list} />
    </section>
  );
}

function NewStockItemForm({ onCreated, onCancel }: CreateProps<StockItem>) {
  const { t } = useI18n();
  const { api } = useSession();
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('unit');
  const [reorderLevel, setReorderLevel] = useState('0');
  const [initialQuantity, setInitialQuantity] = useState('0');

  const isCount = (value: string) => /^\d+$/.test(value.trim());
  const ready = filled(sku, name, unit) && isCount(reorderLevel) && isCount(initialQuantity);

  const create = async () => onCreated(await stockApi(api).create({
    sku: sku.trim(), name: name.trim(), unit: unit.trim(), reorderLevel: Number(reorderLevel), initialQuantity: Number(initialQuantity),
  }));

  return (
    <FormCard label={t('stock.newStockItem')} submitLabel={t('stock.register')} busyLabel={t('assetForm.registering')} ready={ready} onSubmit={create} onCancel={onCancel}>
      <TextField label="SKU" value={sku} onChange={setSku} maxLength={64} />
      <TextField label={t('common.name')} value={name} onChange={setName} maxLength={160} />
      <TextField label={t('licences.unit')} value={unit} onChange={setUnit} maxLength={20} />
      <TextField label={t('stock.reorderLevel')} value={reorderLevel} onChange={setReorderLevel} inputMode="numeric" />
      <TextField label={t('stock.openingQuantity')} value={initialQuantity} onChange={setInitialQuantity} inputMode="numeric" />
    </FormCard>
  );
}

function StockDetail({ id, onClose, onChanged }: DetailProps) {
  const { t } = useI18n();
  const { api } = useSession();
  const stock = stockApi(api);
  const detail = useAsync<{ item: StockItem; history: StockEntry[] }>(
    async () => ({ item: await stock.retrieve(id), history: await stock.history(id) }),
    [id],
  );
  const [kind, setKind] = useState<StockMovement>('receive');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const { run, busy, error } = useAction(() => { detail.reload(); onChanged(); });

  const item = detail.data?.item;
  const amount = quantity.trim() === '' || !/^\d+$/.test(quantity.trim()) ? undefined : Number(quantity);
  const valid = amount !== undefined && (kind === 'adjust' ? reason.trim() !== '' : amount > 0);

  const move = (movement: () => Promise<unknown>) => run(async () => {
    await movement();
    setQuantity('');
    setReason('');
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || amount === undefined) return;
    const note = reason.trim() || undefined;
    void move(() => (kind === 'receive' ? stock.receive(id, amount, note) : kind === 'issue' ? stock.issue(id, amount, note) : stock.adjust(id, amount, reason.trim())));
  }

  return (
    <DetailPanel label={t('stock.detail')} title={item?.name ?? t('stock.one')} error={detail.error ?? error} onClose={onClose}>
      {item && (
        <>
          <dl>
            <dt>SKU</dt><dd><code>{item.sku}</code></dd>
            <dt>{t('stock.onHand')}</dt><dd>{item.onHand} {item.unit}{item.belowReorderLevel && item.status === 'ACTIVE' ? t('stock.atReorder') : ''}</dd>
            <dt>{t('stock.reorderAt')}</dt><dd>{item.reorderLevel}</dd>
            <dt>{t('common.status')}</dt><dd><StatusBadge status={item.status} /></dd>
          </dl>
          {item.status === 'ACTIVE' && (
            <form className="form" aria-label={t('stock.move')} onSubmit={submit}>
              <label>
                {t('stock.movement')}
                <select value={kind} onChange={(e) => setKind(e.target.value as StockMovement)}>
                  <option value="receive">{t('stock.receive')}</option>
                  <option value="issue">{t('stock.issue')}</option>
                  <option value="adjust">{t('stock.adjust')}</option>
                </select>
              </label>
              <TextField label={kind === 'adjust' ? t('stock.counted') : t('procurement.quantity')} value={quantity} onChange={setQuantity} inputMode="numeric" />
              <TextField label={kind === 'adjust' ? t('stock.reasonRequired') : t('stock.reasonOptional')} value={reason} onChange={setReason} maxLength={200} />
              <div className="actions">
                <button type="submit" className="primary" disabled={!valid || busy}>{t('itsm.apply')}</button>
                <button type="button" disabled={busy} onClick={() => void move(() => stock.discontinue(id))}>{t('stock.discontinue')}</button>
              </div>
            </form>
          )}
          <AuditTrail entries={detail.data?.history.map((entry) => ({ ...entry, detail: entry.reason }))} more={({ quantity: moved, balanceAfter }) => (
            <>{moved !== 0 && ` - ${moved > 0 ? '+' : ''}${moved}`} {t('stock.balance', { balance: balanceAfter })}</>
          )} />
        </>
      )}
    </DetailPanel>
  );
}
