import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { LanguageProvider } from '../i18n';
import { fakeFetch, inParts, ORG, renderWithSession } from '../test-utils';
import { ApprovalsPage } from './Approvals';
import { BackupsPage } from './Backups';
import { DiscoveryPage } from './Discovery';
import { IncidentsPage } from './Incidents';
import { StockPage } from './Stock';
import { TopologyPage } from './Topology';

beforeEach(() => { sessionStorage.clear(); localStorage.clear(); });

const me = { organisationId: ORG, executor: '0a0a0a0a-0000-4000-8000-000000000001' };
const at = '2026-12-29T10:00:00Z';
const incident = (id: string) => ({ id, organisationId: ORG, title: `Incident ${id}`, description: 'd', impact: 'LOW', urgency: 'LOW', priority: 'P4', status: 'NEW', requesterId: 'r', affectedAssetIds: [], relatedChangeIds: [], createdAt: at, updatedAt: at });

describe('a list that comes in parts', () => {
  it('says that there are more, adds them below, and repeats none when a new one came in between', async () => {
    let incidents = ['5', '4', '3', '2', '1'].map(incident);
    const { impl, calls } = fakeFetch((r) => (r.url.pathname.endsWith('/it-incident-management/v1/retrieve') ? inParts(r.url, incidents) : undefined));
    renderWithSession(<IncidentsPage />, impl, me);
    const user = userEvent.setup();

    expect(await screen.findByText('2 most recent, there are more')).toBeInTheDocument();
    incidents = [incident('6'), ...incidents];
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('4 most recent, there are more')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Load more' }));

    expect(await screen.findByText('5 shown')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Incident/ }).map((b) => b.textContent)).toEqual(['5', '4', '3', '2', '1'].map((id) => `Incident ${id}`));
    expect(calls.map((c) => c.url.search)).toEqual(['?openOnly=true', '?openOnly=true&cursor=4', '?openOnly=true&cursor=2']);
  });

  it('says it in Portuguese', async () => {
    const { impl } = fakeFetch((r) => inParts(r.url, ['3', '2', '1'].map(incident)));
    renderWithSession(<LanguageProvider initial="pt"><IncidentsPage /></LanguageProvider>, impl, me);

    expect(await screen.findByText('2 mais recentes, há mais')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Carregar mais' })).toBeInTheDocument();
  });

  it('has the button under the cards of the discovery queue too', async () => {
    const found = (id: string) => ({ id, organisationId: ORG, source: 'nmap', externalKey: id, name: `Host ${id}`, status: 'DISCOVERED', attributes: {}, discoveredAt: at, createdAt: at, updatedAt: at, lastSeenAt: at });
    const { impl } = fakeFetch((r) => inParts(r.url, ['3', '2', '1'].map(found)));
    renderWithSession(<DiscoveryPage />, impl, me);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('3 items')).toBeInTheDocument();
  });
});

describe('the approval inbox', () => {
  it('is oldest first, so it does not call them the most recent', async () => {
    const request = (id: string) => ({ id, organisationId: ORG, subjectType: 'CHANGE', subjectId: id, requesterId: 'someone', status: 'PENDING', stages: [{ requiredApprovals: 1, eligibleApproverIds: [me.executor] }], currentStage: 1, requiredApprovals: 1, decisions: [], createdAt: at, updatedAt: at });
    const { impl } = fakeFetch((r) => inParts(r.url, ['1', '2', '3'].map(request)));
    renderWithSession(<ApprovalsPage />, impl, me);
    const user = userEvent.setup();

    expect(await screen.findByText('2 shown, there are more')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Approve' })).toHaveLength(3));
    expect(screen.queryByText(/there are more/)).not.toBeInTheDocument();
  });
});

describe('stock', () => {
  it('searches the whole list, not only the part on the screen', async () => {
    const item = (id: string) => ({ id, organisationId: ORG, sku: `SKU-${id}`, name: `Item ${id}`, unit: 'unit', onHand: 1, reorderLevel: 0, belowReorderLevel: false, status: 'ACTIVE', createdAt: at, updatedAt: at });
    const { impl, calls } = fakeFetch((r) => inParts(r.url, ['1', '2', '3', '4', '5'].map(item)));
    renderWithSession(<StockPage />, impl, me);
    const user = userEvent.setup();

    expect(await screen.findByText('2 shown, there are more')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Search by SKU or name'), 'item 5');

    expect(await screen.findByRole('button', { name: 'SKU-5' })).toBeInTheDocument();
    expect(screen.getByText('1 shown')).toBeInTheDocument();
    expect(calls.map((c) => c.url.search)).toEqual(['', '?limit=500']);
  });
});

describe('the graph', () => {
  it('is drawn with every node and every edge, however many parts they come in', async () => {
    const ids = Array.from({ length: 501 }, (_, i) => `n${i}`);
    const { impl, calls } = fakeFetch((r) => inParts(r.url, r.url.pathname.endsWith('/edge/retrieve')
      ? [{ id: 'e1', organisationId: ORG, relationshipType: 'DEPENDS_ON', sourceNodeId: 'n0', targetNodeId: 'n500', status: 'ACTIVE', createdAt: at, updatedAt: at } as { id: string }]
      : ids.map((id) => ({ id, organisationId: ORG, nodeType: 'ASSET', externalId: id, label: id, status: 'ACTIVE', createdAt: at, updatedAt: at }))));
    renderWithSession(<TopologyPage />, impl, me);

    await waitFor(() => expect(document.querySelectorAll('[role="button"][aria-label*="ASSET"]')).toHaveLength(501), { timeout: 5000 });
    expect(calls.filter((c) => c.url.pathname.endsWith('/v1/retrieve')).map((c) => c.url.search)).toEqual(['?status=ACTIVE&limit=500', '?status=ACTIVE&limit=500&cursor=n499']);
  });
});

describe('a history with a ceiling', () => {
  it('says under the table that there are more than it shows', async () => {
    const policy = { id: 'p1', organisationId: ORG, name: 'Orders db', assetId: 'a1', frequencyHours: 24, rpoHours: 48, rtoMinutes: 120, retentionDays: 30, status: 'ACTIVE', protection: 'OK', restoreTest: 'NOT_REQUIRED', createdAt: at, updatedAt: at };
    const run = (n: number) => ({ id: `r${n}`, organisationId: ORG, policyId: 'p1', kind: 'BACKUP', outcome: 'SUCCEEDED', startedAt: at, durationMinutes: 3, reportedBy: 'agent', createdAt: at });
    const { impl, calls } = fakeFetch((r) => {
      if (r.url.pathname.endsWith('/run/retrieve')) return { body: Array.from({ length: 21 }, (_, i) => run(i)) };
      if (r.url.pathname.endsWith('/audit-log/retrieve')) return { body: [] };
      return { body: r.url.pathname.endsWith('/v1/retrieve') ? [policy] : policy };
    });
    renderWithSession(<BackupsPage />, impl, me);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Orders db' }));
    const table = await screen.findByRole('table', { name: 'Recent runs' });
    expect(within(table).getAllByRole('row')).toHaveLength(21);
    expect(screen.getByText('20 most recent, there are more')).toBeInTheDocument();
    expect(calls.find((c) => c.url.pathname.endsWith('/run/retrieve'))!.url.searchParams.get('limit')).toBe('21');
  });
});
