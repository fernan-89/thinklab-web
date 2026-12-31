import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { LanguageProvider } from '../i18n';
import { fakeFetch, inParts, jwtWith, ORG, renderWithSession, type Handler } from '../test-utils';
import { AccessKeysPage } from './AccessKeys';

beforeEach(() => sessionStorage.clear());

const KEYS = '/api/party-authentication/v1/access-key';
const key = (over: Record<string, unknown> = {}) => ({ id: 'k1', userId: 'u1', name: 'Laptop', status: 'ACTIVE', createdAt: '2026-12-01T10:00:00Z', expiresAt: '2027-03-01T10:00:00Z', ...over });
const session = (role: string) => ({ organisationId: ORG, executor: 'u1', accessToken: jwtWith({ sub: 'u1', tid: ORG, role }) });

/** The keys as the service has them: creating adds one, and cancelling changes one. */
function service(keys: ReturnType<typeof key>[] = []): Handler {
  return ({ method, url, body }) => {
    if (url.pathname === `${KEYS}/retrieve`) return inParts(url, keys);
    if (method === 'POST' && url.pathname === `${KEYS}/initiate`) {
      const made = key({ id: 'k9', name: (body as { name: string }).name });
      keys.unshift(made);
      return { status: 201, body: { ...made, accessKey: 'tlk_shown-once' } };
    }
    const cancelled = keys.find((one) => url.pathname === `${KEYS}/${one.id}/control/revoke`);
    if (cancelled) { cancelled.status = 'REVOKED'; return { status: 204 }; }
    return undefined;
  };
}

describe('the keys of AI assistants', () => {
  it('lists the keys of the person, says how each one stands and only offers to cancel one in use', async () => {
    const { impl } = fakeFetch(service([key(), key({ id: 'k2', name: 'Old laptop', status: 'EXPIRED' }), key({ id: 'k3', name: 'Lost', status: 'REVOKED' })]));
    renderWithSession(<AccessKeysPage />, impl);

    expect(within((await screen.findByText('Laptop')).closest('li')!).getByText('In use')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('Lost')).toBeInTheDocument();
    expect(screen.getByText('Expired')).toBeInTheDocument();
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Cancel key/ })).toHaveLength(1);
  });

  it('shows a new key once, with the command that connects Claude Code, and forgets it', async () => {
    const user = userEvent.setup();
    const { impl, calls } = fakeFetch(service());
    renderWithSession(<AccessKeysPage />, impl);

    expect(await screen.findByText('You have no keys yet.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'New key' }));
    expect(screen.getByRole('button', { name: 'Create key' })).toBeDisabled();
    await user.type(screen.getByLabelText('Name (where you will use it)'), ' Desk ');
    await user.click(screen.getByRole('button', { name: 'Create key' }));

    const shown = within(await screen.findByRole('region', { name: 'Your new key' }));
    expect(shown.getByText('tlk_shown-once')).toBeInTheDocument();
    expect(shown.getByText(`claude mcp add --transport http thinklab ${window.location.origin}/api/platform-mcp/v1/mcp --header "Authorization: Bearer tlk_shown-once"`)).toBeInTheDocument();
    expect(calls.find((call) => call.method === 'POST')?.body).toEqual({ name: 'Desk' });

    await user.click(shown.getByRole('button', { name: 'Copy: Key' }));
    expect(await navigator.clipboard.readText()).toBe('tlk_shown-once');
    expect(shown.getByRole('button', { name: 'Copy: Key' })).toHaveTextContent('Copied');

    await user.click(shown.getByRole('button', { name: 'I have kept it' }));
    expect(screen.queryByText(/tlk_shown-once/)).not.toBeInTheDocument();
    expect(await screen.findByText('Desk')).toBeInTheDocument();
    expect(JSON.stringify([{ ...sessionStorage }, { ...localStorage }])).not.toContain('tlk_');
  });

  it('cancels a key only after asking once more', async () => {
    const { impl, calls } = fakeFetch(service([key()]));
    renderWithSession(<AccessKeysPage />, impl);
    const cancelling = () => calls.filter((call) => call.method === 'PUT').length;

    await userEvent.click(await screen.findByRole('button', { name: 'Cancel key Laptop' }));
    expect(screen.getByText('It stops working and does not come back.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Keep it' }));
    expect(cancelling()).toBe(0);

    await userEvent.click(screen.getByRole('button', { name: 'Cancel key Laptop' }));
    await userEvent.click(screen.getByRole('button', { name: 'Yes, cancel' }));
    expect(await screen.findByText('Cancelled')).toBeInTheDocument();
    expect(cancelling()).toBe(1);
  });

  it('says why a key was not made', async () => {
    const { impl } = fakeFetch((call) => (call.method === 'POST' ? { status: 403, body: { title: 'Forbidden', status: 403, error_code: 'ERR-USR-00403', detail: 'No key for this role.' } } : { body: [] }));
    renderWithSession(<AccessKeysPage />, impl);
    await userEvent.click(screen.getByRole('button', { name: 'New key' }));
    await userEvent.type(screen.getByLabelText('Name (where you will use it)'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Create key' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No key for this role.');
  });

  it('is in Portuguese too', async () => {
    renderWithSession(<LanguageProvider initial="pt"><AccessKeysPage /></LanguageProvider>, fakeFetch(service([key()])).impl);
    expect(await screen.findByText('Em uso')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Assistentes de IA' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nova chave' })).toBeInTheDocument();
  });

  it('has its own address, and someone who can have no key is taken to their first page', async () => {
    const { unmount } = renderWithSession(<App />, fakeFetch(service()).impl, session('OPERATOR'), '/access-keys');
    expect(await screen.findByRole('heading', { name: 'AI assistants' })).toBeInTheDocument();
    unmount();

    renderWithSession(<App />, fakeFetch(() => ({ body: [] })).impl, session('VIEWER'), '/access-keys');
    await waitFor(() => expect(screen.getByRole('heading', { name: 'What is broken' })).toBeInTheDocument());
  });
});
