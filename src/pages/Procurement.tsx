import { useState } from 'react';
import { procurementApi } from '../api/services';
import {
  COST_CURRENCIES, LINE_CATEGORIES, ORDER_FULFILMENTS, ORDER_STATUSES,
  type AuditEntry, type CostCurrency, type LineCategory, type OrderFulfilment, type OrderReceipt, type OrderStatus, type PurchaseOrder,
} from '../api/types';
import { useSession } from '../auth/session';
import { AuditTrail, DetailPanel, type DetailProps } from '../components/Detail';
import { ProblemBanner, StatusBadge } from '../components/Feedback';
import { byName, CheckField, filled, FormCard, SelectField, TextField, type CreateProps } from '../components/Form';
import { byId, ItemTable } from '../components/ItemTable';
import { Tiles } from '../components/RegisterPage';
import { SelectFilter } from '../components/SelectFilter';
import { Shown } from '../components/Shown';
import { when } from '../format';
import { useI18n } from '../i18n';
import { useAction } from '../useAction';
import { useAsync } from '../useAsync';
import { useList } from '../useList';
import { useSelectedItem } from '../useSelectedItem';

const money = (value: number, currency: string) => `${value.toFixed(2)} ${currency}`;

export function ProcurementPage() {
  const { t, enumValue, status: statusLabel } = useI18n();
  const { api } = useSession();
  const orders = procurementApi(api);
  const [statusFilter, setStatusFilter] = useState<OrderStatus>();
  const [currencyFilter, setCurrencyFilter] = useState<CostCurrency>();
  const [fulfilmentFilter, setFulfilmentFilter] = useState<OrderFulfilment>();
  const [lateOnly, setLateOnly] = useState(false);
  const [selectedId, setSelectedId] = useSelectedItem();
  const [creating, setCreating] = useState(false);

  const summary = useAsync(() => orders.summary(), []);
  const list = useList(
    () => orders.list({ status: statusFilter, currency: currencyFilter, fulfilment: fulfilmentFilter, late: lateOnly }),
    [statusFilter, currencyFilter, fulfilmentFilter, lateOnly],
  );
  const reloadAll = () => { list.reload(); summary.reload(); };
  const counted = summary.data;
  const inStatus = (status: OrderStatus) => counted && (counted.byStatus[status] ?? 0);

  return (
    <section>
      <div className="page-head">
        <h1>{t('nav.procurement')}</h1>
        <button type="button" className="primary" onClick={() => setCreating(true)} disabled={creating}>{t('procurement.new')}</button>
      </div>
      <p className="muted">{t('procurement.intro')}</p>
      <Tiles tiles={[
        [t('procurement.late'), counted?.late],
        [t('procurement.waiting'), inStatus('PENDING_APPROVAL')],
        [t('procurement.approvedNotPlaced'), inStatus('APPROVED')],
        [t('procurement.placed'), inStatus('ORDERED')],
        [t('common.total'), counted?.total],
      ]} />
      <ProblemBanner error={summary.error} />
      <ApprovalBands />
      {creating && <NewOrderForm onCancel={() => setCreating(false)} onCreated={(order) => { setCreating(false); setSelectedId(order.id); reloadAll(); }} />}
      <div className="filters">
        <SelectFilter label={t('common.status')} any={t('patches.anyStatus')} options={ORDER_STATUSES} text={statusLabel} value={statusFilter} onChange={setStatusFilter} />
        <SelectFilter label={t('procurement.currency')} any={t('procurement.anyCurrency')} options={COST_CURRENCIES} value={currencyFilter} onChange={setCurrencyFilter} />
        <SelectFilter label={t('procurement.received')} any={t('procurement.anyReceiving')} options={ORDER_FULFILMENTS} text={enumValue} value={fulfilmentFilter} onChange={setFulfilmentFilter} />
        <CheckField label={t('procurement.lateOnly')} checked={lateOnly} onChange={setLateOnly} />
        <Shown list={list} />
      </div>
      <ProblemBanner error={list.error} />
      <div className="split">
        <ItemTable label={t('procurement.orders')} items={list.data} empty={t('procurement.noOrders')} loading={list.loading} rowKey={byId} openId={selectedId} onOpen={setSelectedId} columns={[
          { head: t('vendors.reference'), cell: (order) => order.reference },
          { head: t('common.status'), cell: (order) => <StatusBadge status={order.status} /> },
          { head: t('common.total'), cell: (order) => money(order.total, order.currency) },
          { head: t('procurement.received'), cell: (order) => <>{order.fulfilment === 'NOT_ORDERED' ? <span className="muted">-</span> : <StatusBadge status={order.fulfilment} />}{order.late && <> <StatusBadge status="LATE" /></>}</> },
          { head: t('procurement.expected'), cell: (order) => order.expectedOn ?? <span className="muted">-</span> },
        ]} />
        {selectedId && <OrderDetail key={selectedId} id={selectedId} onClose={() => setSelectedId(undefined)} onChanged={reloadAll} />}
      </div>
    </section>
  );
}

/**
 * The approval bands (procurement ADR-036): in a currency, from an amount up, an order is sent for approval against a policy. The band of an order is the one with
 * the greatest lower bound not above its total; with none, an order cannot be sent for approval.
 */
function ApprovalBands() {
  const { t } = useI18n();
  const { api } = useSession();
  const bands = useAsync(() => procurementApi(api).bands(), []);
  const [currency, setCurrency] = useState<CostCurrency>('BRL');
  const [fromAmount, setFromAmount] = useState('0');
  const [policyId, setPolicyId] = useState('');
  const { run, busy, error } = useAction(() => bands.reload());
  const ready = filled(fromAmount, policyId);

  return (
    <section className="card" aria-label={t('procurement.bands')}>
      <h2>{t('procurement.bands')}</h2>
      <p className="muted">{t('procurement.bandsIntro')}</p>
      <ProblemBanner error={bands.error} />
      {bands.data?.length === 0 && !bands.loading && (
        <div className="banner" role="status">{t('procurement.noBand')}</div>
      )}
      {bands.data && bands.data.length > 0 && (
        <ItemTable label={t('procurement.bandsAria')} items={bands.data} rowKey={byId} columns={[
          { head: t('procurement.currency'), cell: (band) => band.currency },
          { head: t('alerts.from'), cell: (band) => money(band.fromAmount, band.currency) },
          { head: t('ops.policy'), cell: (band) => band.policyId, className: 'code' },
          { head: t('procurement.madeBy'), cell: (band) => band.createdBy },
          { cell: (band) => <button type="button" disabled={busy} onClick={() => void run(() => procurementApi(api).retireBand(band.id))}>{t('procurement.retireBand', { currency: band.currency, amount: band.fromAmount.toFixed(2) })}</button> },
        ]} />
      )}
      <form className="form" aria-label={t('procurement.newBand')} onSubmit={(e) => { e.preventDefault(); if (ready) void run(() => procurementApi(api).createBand({ currency, fromAmount: Number(fromAmount), policyId: policyId.trim() })); }}>
        <SelectField label={t('procurement.bandCurrency')} value={currency} onChange={setCurrency} options={COST_CURRENCIES} />
        <TextField label={t('procurement.fromAmount')} value={fromAmount} onChange={setFromAmount} inputMode="decimal" />
        <TextField label={t('procurement.policyId')} value={policyId} onChange={setPolicyId} />
        <ProblemBanner error={error} />
        <div className="actions"><button type="submit" className="primary" disabled={!ready || busy}>{t('procurement.makeBand')}</button></div>
      </form>
    </section>
  );
}

interface LineDraft { category: LineCategory; item: string; quantity: string; unitPrice: string }
const emptyLine = (): LineDraft => ({ category: 'HARDWARE', item: '', quantity: '1', unitPrice: '' });

function NewOrderForm({ onCreated, onCancel }: CreateProps<PurchaseOrder>) {
  const { t, enumValue } = useI18n();
  const { api, session } = useSession();
  const [reference, setReference] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [requesterId, setRequesterId] = useState(session?.executor ?? '');
  const [currency, setCurrency] = useState<CostCurrency>('BRL');
  const [expectedOn, setExpectedOn] = useState('');
  const [lines, setLines] = useState<LineDraft[]>([emptyLine()]);
  const ready = filled(reference, vendorId, requesterId) && lines.every((line) => filled(line.item, line.quantity, line.unitPrice));
  const setLine = (index: number, change: Partial<LineDraft>) => setLines(lines.map((line, i) => (i === index ? { ...line, ...change } : line)));

  const create = async () => onCreated(await procurementApi(api).create({
    reference: reference.trim(), vendorId: vendorId.trim(), requesterId: requesterId.trim(), currency, expectedOn: expectedOn || undefined,
    lines: lines.map((line) => ({ category: line.category, item: line.item.trim(), quantity: Number(line.quantity), unitPrice: Number(line.unitPrice) })),
  }));

  return (
    <FormCard label={t('procurement.new')} title={t('procurement.newOrder')} submitLabel={t('procurement.createOrder')} ready={ready} onSubmit={create} onCancel={onCancel}>
      <TextField label={t('vendors.reference')} value={reference} onChange={setReference} maxLength={40} />
      <TextField label={t('procurement.vendorId')} value={vendorId} onChange={setVendorId} />
      <TextField label={t('procurement.requesterId')} value={requesterId} onChange={setRequesterId} />
      <SelectField label={t('procurement.currency')} value={currency} onChange={setCurrency} options={COST_CURRENCIES} />
      <TextField label={t('procurement.expectedOn')} value={expectedOn} onChange={setExpectedOn} type="date" />
      <h3>{t('procurement.lines')}</h3>
      {lines.map((line, index) => (
        <fieldset key={index} className="line" aria-label={t('procurement.lineN', { n: index + 1 })}>
          <select aria-label={t('procurement.categoryN', { n: index + 1 })} value={line.category} onChange={(e) => setLine(index, { category: e.target.value as LineCategory })}>
            {LINE_CATEGORIES.map((value) => <option key={value} value={value}>{enumValue(value)}</option>)}
          </select>
          <input aria-label={t('procurement.itemN', { n: index + 1 })} placeholder={t('procurement.itemPlaceholder')} value={line.item} maxLength={64} onChange={(e) => setLine(index, { item: e.target.value })} />
          <input aria-label={t('procurement.quantityN', { n: index + 1 })} inputMode="numeric" value={line.quantity} onChange={(e) => setLine(index, { quantity: e.target.value })} />
          <input aria-label={t('procurement.unitPriceN', { n: index + 1 })} inputMode="decimal" placeholder={t('procurement.unitPrice')} value={line.unitPrice} onChange={(e) => setLine(index, { unitPrice: e.target.value })} />
          {lines.length > 1 && <button type="button" onClick={() => setLines(lines.filter((_, i) => i !== index))}>{t('procurement.removeLine', { n: index + 1 })}</button>}
        </fieldset>
      ))}
      <button type="button" onClick={() => setLines([...lines, emptyLine()])} disabled={lines.length >= 50}>{t('procurement.addLine')}</button>
    </FormCard>
  );
}

function OrderDetail({ id, onClose, onChanged }: DetailProps) {
  const { t, locale, enumValue } = useI18n();
  const { api } = useSession();
  const orders = procurementApi(api);
  const detail = useAsync<{ order: PurchaseOrder; receipts: OrderReceipt[]; trail: AuditEntry[] }>(async () => {
    const [order, receipts, trail] = await Promise.all([orders.retrieve(id), orders.receipts(id), orders.auditLog(id)]);
    return { order, receipts, trail };
  }, [id]);
  const { run, busy, error } = useAction(() => { detail.reload(); onChanged(); });
  const [approverId, setApproverId] = useState('');
  const [lineNo, setLineNo] = useState('1');
  const [deliveryRef, setDeliveryRef] = useState('');
  const [quantity, setQuantity] = useState('');
  const order = detail.data?.order;

  return (
    <DetailPanel label={t('procurement.detail')} title={order?.reference ?? t('procurement.one')} error={error ?? detail.error} onClose={onClose}>
      {order && (
        <>
          <p><StatusBadge status={order.status} />{order.status === 'ORDERED' && <> <StatusBadge status={order.fulfilment} /></>}{order.late && <> <StatusBadge status="LATE" /></>}</p>
          <dl>
            <dt>{t('common.total')}</dt><dd>{money(order.total, order.currency)}</dd>
            <dt>{t('vendors.vendor')}</dt><dd className="code">{order.vendorId}</dd>
            <dt>{t('procurement.requester')}</dt><dd className="code">{order.requesterId}</dd>
            {order.expectedOn && <><dt>{t('procurement.expectedOnDetail')}</dt><dd>{order.expectedOn}</dd></>}
            {order.orderedAt && <><dt>{t('procurement.placed')}</dt><dd>{when(order.orderedAt, locale)}</dd></>}
          </dl>
          <h3>{t('procurement.lines')}</h3>
          <ItemTable label={t('procurement.lines')} items={order.lines} rowKey={(line) => String(line.lineNo)} columns={[
            { head: '#', cell: (line) => line.lineNo },
            { head: t('common.category'), cell: (line) => enumValue(line.category) },
            { head: t('integrations.item'), cell: (line) => line.item, className: 'code' },
            { head: t('procurement.unitPrice'), cell: (line) => line.unitPrice.toFixed(2) },
            { head: t('procurement.ordered'), cell: (line) => line.quantity },
            { head: t('procurement.received'), cell: (line) => line.received },
            { head: t('procurement.left'), cell: (line) => line.remaining },
          ]} />
          <div className="actions" aria-label={t('itsm.actions')}>
            {order.status === 'DRAFT' && <button type="button" disabled={busy || order.lines.length === 0} onClick={() => void run(() => orders.submit(id))}>{t('procurement.sendApproval')}</button>}
            {order.status === 'APPROVED' && <button type="button" disabled={busy} onClick={() => void run(() => orders.place(id))}>{t('procurement.place')}</button>}
            {['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'ORDERED'].includes(order.status) && !(order.status === 'ORDERED' && detail.data!.receipts.length > 0)
              && <button type="button" disabled={busy} onClick={() => void run(() => orders.cancel(id))}>{t('procurement.cancelOrder')}</button>}
          </div>
          {order.status === 'PENDING_APPROVAL' && (
            <form className="form" aria-label={t('procurement.decision')} onSubmit={(e) => e.preventDefault()}>
              <TextField label={t('procurement.approverId')} value={approverId} onChange={setApproverId} />
              <div className="actions">
                <button type="button" disabled={busy || !filled(approverId)} onClick={() => void run(() => orders.decide(id, approverId.trim(), 'APPROVE'))}>{t('requests.approve')}</button>
                <button type="button" disabled={busy || !filled(approverId)} onClick={() => void run(() => orders.decide(id, approverId.trim(), 'REJECT'))}>{t('requests.reject')}</button>
              </div>
            </form>
          )}
          {order.status === 'ORDERED' && (
            <form className="form" aria-label={t('procurement.receiveGoods')} onSubmit={(e) => { e.preventDefault(); void run(() => orders.receive(id, { lineNo: Number(lineNo), deliveryRef: deliveryRef.trim(), quantity: Number(quantity) }).then(() => { setDeliveryRef(''); setQuantity(''); })); }}>
              <SelectField label={t('procurement.line')} value={lineNo} onChange={setLineNo} {...byName(order.lines.map((line) => ({ id: String(line.lineNo), name: `${line.lineNo}: ${line.item}` })))} />
              <TextField label={t('procurement.deliveryRef')} value={deliveryRef} onChange={setDeliveryRef} maxLength={40} />
              <TextField label={t('procurement.quantityReceived')} value={quantity} onChange={setQuantity} inputMode="numeric" />
              <button type="submit" className="primary" disabled={busy || !filled(deliveryRef, quantity)}>{t('procurement.recordReceipt')}</button>
            </form>
          )}
          <h3>{t('procurement.receipts')}</h3>
          <ItemTable label={t('procurement.receipts')} items={detail.data?.receipts} empty={t('procurement.nothingReceived')} rowKey={(receipt) => `${receipt.lineNo}-${receipt.deliveryRef}`} columns={[
            { head: t('procurement.line'), cell: (receipt) => receipt.lineNo },
            { head: t('procurement.delivery'), cell: (receipt) => receipt.deliveryRef, className: 'code' },
            { head: t('procurement.quantity'), cell: (receipt) => receipt.quantity },
            { head: t('audit.col.when'), cell: (receipt) => when(receipt.receivedAt, locale) },
            { head: t('ops.by'), cell: (receipt) => receipt.reportedBy },
          ]} />
          <AuditTrail entries={detail.data?.trail} />
        </>
      )}
    </DetailPanel>
  );
}
