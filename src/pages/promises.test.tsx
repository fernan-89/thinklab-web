import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { PROMISE_REGISTRIES } from '../api/services';
import { LanguageProvider } from '../i18n';
import { fakeFetch, jwtWith, ORG, renderWithSession, type Handler } from '../test-utils';
import { PromisesPage } from './Promises';

beforeEach(() => sessionStorage.clear());

const promise = (over: Record<string, unknown> = {}) => ({
  id: 'p1', name: 'Files daily', assetId: 'a1', verdict: 'BROKEN', code: 'BACKUP_RPO_BREACHED', status: 'ACTIVE', changedAt: '2026-12-27T02:10:00Z', ...over,
});

/** Each registry answers what is given for it, and nothing broken otherwise. */
const registries = (answers: Record<string, unknown[] | { status: number; code: string }>): Handler => (r) => {
  const domain = PROMISE_REGISTRIES.map((registry) => registry.domain).find((name) => r.url.pathname === `/api/${name}/v1/promises/retrieve`);
  if (!domain) return { body: [] };
  const answer = answers[domain] ?? [];
  return Array.isArray(answer) ? { body: answer } : { status: answer.status, body: { title: 'Refused', error_code: answer.code } };
};
const DOWN = { status: 502, code: 'ERR-GTW-00502' };
const NOT_IN_EDITION = { status: 404, code: 'ERR-GTW-00404' };
const group = (name: string) => within(screen.getByRole('region', { name }));

describe('what is broken', () => {
  it('shows each registry with something broken, its promises from the oldest change to the newest, and which ones have nothing', async () => {
    const { impl, calls } = fakeFetch(registries({
      'it-backup-registry': [
        promise({ id: 'p2', name: 'ERP weekly', code: 'BACKUP_RESTORE_TEST_OVERDUE', changedAt: '2026-12-28T03:00:00Z' }),
        promise(),
        promise({ id: 'p3', name: 'Healthy', verdict: 'KEPT', code: undefined }),
        promise({ id: 'p4', name: 'Never judged', verdict: 'NOT_JUDGED', code: undefined }),
      ],
      'it-license-registry': [promise({ id: 'l1', name: 'Office suite', code: 'LICENSE_OVER_LIMIT' })],
    }));
    renderWithSession(<PromisesPage />, impl);

    expect(await screen.findByText(/^Broken: 3\. Ending soon: 0\. Read at/)).toBeInTheDocument();
    const lines = group('Backups').getAllByRole('listitem');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toHaveTextContent('Files daily');
    expect(lines[0]).toHaveTextContent('The last backup is too old');
    expect(lines[0]).toHaveTextContent(/Updated 27 Dec 2026/);
    expect(lines[1]).toHaveTextContent('The restore test is overdue');
    expect(group('Licenses').getByText('More seats in use than were bought')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(['Backups 2', 'Licenses 1']);
    expect(screen.getByText('Nothing broken in: Recovery, Patches, Capacity, Cloud inventory, Vendors and Procurement.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(calls).toHaveLength(8);
    expect(calls[0].url.search).toBe('?changedWithinDays=1&limit=500');
  });

  it('keeps an agreement that is only about to end apart from what is broken', async () => {
    const { impl } = fakeFetch(registries({
      'it-vendor-registry': [promise({ id: 'v1', name: 'CT-1', code: 'AGREEMENT_EXPIRED' }), promise({ id: 'v2', name: 'CT-2', code: 'AGREEMENT_EXPIRING' })],
    }));
    renderWithSession(<PromisesPage />, impl);

    expect(await screen.findByText(/^Broken: 1\. Ending soon: 1\./)).toBeInTheDocument();
    expect(group('Vendors').getAllByRole('listitem')).toHaveLength(1);
    expect(group('Ending soon').getByRole('link', { name: 'CT-2' })).toHaveAttribute('href', '/vendors?item=v2');
  });

  it('says so when nothing is broken', async () => {
    renderWithSession(<PromisesPage />, fakeFetch(registries({})).impl);

    expect(await screen.findByText('Nothing is broken.')).toBeInTheDocument();
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });

  it('names a registry that did not answer, and never says that all is well while one is missing', async () => {
    renderWithSession(<PromisesPage />, fakeFetch(registries({ 'it-procurement': DOWN, 'it-dr-registry': { status: 504, code: 'ERR-GTW-00504' } })).impl);

    expect(await screen.findByRole('alert')).toHaveTextContent('No answer from: Recovery and Procurement. This list may be incomplete.');
    expect(await screen.findByText('Nothing is broken in: Backups, Patches, Capacity, Cloud inventory, Vendors and Licenses.')).toBeInTheDocument();
    expect(screen.queryByText('Nothing is broken.')).not.toBeInTheDocument();
  });

  it('leaves out the registries that the edition does not have', async () => {
    const others = PROMISE_REGISTRIES.filter((registry) => registry.domain !== 'it-capacity-registry').map((registry) => [registry.domain, NOT_IN_EDITION]);
    renderWithSession(<PromisesPage />, fakeFetch(registries({ ...Object.fromEntries(others), 'it-capacity-registry': [promise({ code: 'CAPACITY_CRITICAL' })] })).impl);

    expect(await screen.findByText(/^Broken: 1\./)).toBeInTheDocument();
    expect(group('Capacity').getByText('Use is at the critical level')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText(/Procurement|Nothing broken/)).not.toBeInTheDocument();
  });

  it('says so in an edition with none of them', async () => {
    renderWithSession(<PromisesPage />, fakeFetch(registries(Object.fromEntries(PROMISE_REGISTRIES.map((registry) => [registry.domain, NOT_IN_EDITION])))).impl);

    expect(await screen.findByText('This edition has none of the registries this screen reads.')).toBeInTheDocument();
  });

  it('shows what already answered while another registry is slow', async () => {
    const { impl } = fakeFetch(registries({ 'it-backup-registry': [promise()] }));
    const slow = ((input: RequestInfo | URL, init?: RequestInit) => (String(input).includes('it-procurement') ? new Promise(() => undefined) : impl(input, init))) as typeof fetch;
    renderWithSession(<PromisesPage />, slow);

    expect(await screen.findByRole('link', { name: 'Files daily' })).toBeInTheDocument();
    expect(await screen.findByText('Reading the registries: 7 of 8')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeDisabled();
  });

  it('reads again when asked to', async () => {
    let broken = [promise()];
    const { impl, calls } = fakeFetch((r) => registries({ 'it-backup-registry': broken })(r));
    renderWithSession(<PromisesPage />, impl);
    await screen.findByText(/^Broken: 1\./);

    broken = [];
    await userEvent.setup().click(screen.getByRole('button', { name: 'Refresh' }));

    expect(await screen.findByText('Nothing is broken.')).toBeInTheDocument();
    expect(calls).toHaveLength(16);
  });

  it('shows ten of a registry and the rest when asked, and says when there are more than were read', async () => {
    const many = Array.from({ length: 500 }, (_, i) => promise({ id: `p${i}`, name: `Policy ${i}` }));
    renderWithSession(<PromisesPage />, fakeFetch(registries({ 'it-backup-registry': many })).impl);

    expect(await screen.findByRole('heading', { name: 'Backups 500 or more' })).toBeInTheDocument();
    expect(group('Backups').getAllByRole('listitem')).toHaveLength(10);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Show all 500' }));
    expect(group('Backups').getAllByRole('listitem')).toHaveLength(500);
  });

  it('shows a code that it does not know yet in plain words', async () => {
    renderWithSession(<PromisesPage />, fakeFetch(registries({ 'it-backup-registry': [promise({ code: 'BACKUP_KEY_LOST' })] })).impl);

    expect(await screen.findByText('backup key lost')).toBeInTheDocument();
  });

  it('speaks Portuguese', async () => {
    renderWithSession(<LanguageProvider initial="pt"><PromisesPage /></LanguageProvider>, fakeFetch(registries({ 'it-backup-registry': [promise()], 'it-procurement': DOWN })).impl);

    expect(await screen.findByText(/^Quebradas: 1\. Vencem em breve: 0\. Lido às/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'O que está quebrado' })).toBeInTheDocument();
    expect(screen.getByText('O último backup é antigo demais')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Sem resposta de: Compras.');
  });
});

describe('who sees it', () => {
  const as = (role: string) => ({ organisationId: ORG, executor: 'user-42', accessToken: jwtWith({ sub: 'user-42', tid: ORG, role }) });

  it.each(['ADMIN', 'OPERATOR', 'VIEWER'])('is where the %s lands, first in the menu', async (role) => {
    renderWithSession(<App />, fakeFetch(registries({})).impl, as(role), '/');

    expect(await screen.findByRole('heading', { name: 'What is broken' })).toBeInTheDocument();
    expect(within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('link')[0]).toHaveTextContent('What is broken');
  });

  it.each(['/', '/promises'])('sends someone who only opens requests to the requests, from %s', async (route) => {
    const { impl, calls } = fakeFetch(registries({}));
    renderWithSession(<App />, impl, as('REQUESTER'), route);

    await waitFor(() => expect(screen.getByRole('link', { name: 'Requests' })).toHaveClass('active'));
    expect(screen.queryByRole('link', { name: 'What is broken' })).not.toBeInTheDocument();
    expect(calls.filter((call) => call.url.pathname.includes('/promises/'))).toHaveLength(0);
  });

  it('opens the item itself on the page of its registry', async () => {
    const handler: Handler = (r) => (r.url.pathname.endsWith('/promises/retrieve') ? registries({ 'it-license-registry': [promise({ id: 'l1', name: 'Office suite', code: 'LICENSE_OVER_LIMIT' })] })(r) : r.url.pathname.includes('/l1/') ? undefined : { body: [] });
    const { impl, calls } = fakeFetch(handler);
    renderWithSession(<App />, impl, undefined, '/promises');

    await userEvent.setup().click(await screen.findByRole('link', { name: 'Office suite' }));

    expect(await screen.findByRole('heading', { name: 'Licenses' })).toBeInTheDocument();
    await waitFor(() => expect(calls.some((call) => call.url.pathname === '/api/it-license-registry/v1/l1/retrieve')).toBe(true));
  });
});
