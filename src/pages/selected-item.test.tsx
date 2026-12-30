import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation, useNavigate } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { fakeFetch, renderWithSession } from '../test-utils';
import { itemPath, useSelectedItem } from '../useSelectedItem';

beforeEach(() => sessionStorage.clear());

const openedBy = (route: string) => {
  const { impl, calls } = fakeFetch((r) => (r.url.pathname.includes('/x1/') ? undefined : { body: r.url.pathname.includes('/summary/') ? { byPresence: {}, byState: {}, byProvider: {}, byKind: {}, byStatus: {} } : [] }));
  renderWithSession(<App />, impl, undefined, route);
  return () => calls.map((call) => call.url.pathname);
};

describe('a link to one item', () => {
  it.each([
    ['/backups', 'it-backup-registry/v1/x1/retrieve'],
    ['/recovery', 'it-dr-registry/v1/x1/retrieve'],
    ['/patches', 'it-patch-registry/v1/x1/retrieve'],
    ['/capacity', 'it-capacity-registry/v1/x1/retrieve'],
    ['/cloud-inventory', 'it-cloud-inventory/v1/x1/retrieve'],
    ['/cloud-costs', 'it-cloud-cost/v1/x1/retrieve'],
    ['/vendors', 'it-vendor-registry/v1/agreement/x1/retrieve'],
    ['/licenses', 'it-license-registry/v1/x1/retrieve'],
    ['/procurement', 'it-procurement/v1/x1/retrieve'],
    ['/network', 'it-ipam/v1/x1/retrieve'],
    ['/health', 'it-health-monitoring/v1/x1/retrieve'],
    ['/assets', 'it-asset-registry/v1/x1/retrieve'],
    ['/stock', 'consumable-inventory/v1/x1/retrieve'],
    ['/incidents', 'it-incident-management/v1/x1/retrieve'],
    ['/problems', 'it-problem-management/v1/x1/retrieve'],
    ['/knowledge', 'it-knowledge-base/v1/x1/retrieve'],
    ['/requests', 'it-service-request/v1/x1/retrieve'],
    ['/approvals', 'workflow-approval/v1/x1/retrieve'],
    ['/integrations', 'it-external-ticketing/v1/x1/retrieve'],
    ['/topology', 'it-topology-graph/v1/x1/blast-radius/retrieve'],
  ])('opens it on %s', async (page, read) => {
    const paths = openedBy(itemPath(page, 'x1'));
    await waitFor(() => expect(paths()).toContain(`/api/${read}`));
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
  });

  it('opens a connection, which has an address of its own beside the linked tickets', async () => {
    const { impl, calls } = fakeFetch((r) => ({ body: r.url.pathname.endsWith('/connection/retrieve') ? [{ id: 'x1', name: 'Jira', provider: 'JIRA', status: 'ACTIVE' }] : [] }));
    renderWithSession(<App />, impl, undefined, '/integrations?connection=x1');
    expect(await screen.findByRole('complementary', { name: 'Connection detail' })).toBeInTheDocument();
    expect(calls.map((call) => call.url.pathname)).not.toContain('/api/it-external-ticketing/v1/x1/retrieve');
  });

  it.each([['/approvals', 'All requests', 'Policies'], ['/requests', 'Requests', 'Catalog']])('on %s it opens the tab of the item, and another tab closes it', async (page, itsTab, other) => {
    openedBy(itemPath(page, 'x1'));
    const user = userEvent.setup();
    expect(await screen.findByRole('complementary')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: itsTab })).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByRole('tab', { name: other }));
    await user.click(screen.getByRole('tab', { name: itsTab }));
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('writes an id with other characters safely', () => {
    expect(itemPath('/backups', 'a b&c')).toBe('/backups?item=a%20b%26c');
  });
});

describe('the steps back', () => {
  function Page() {
    const [item, open] = useSelectedItem();
    const [other, openOther] = useSelectedItem('other');
    const navigate = useNavigate();
    const { pathname } = useLocation();
    return (
      <>
        <p data-testid="where">{pathname} {item ?? 'none'} {other ?? 'none'}</p>
        <button onClick={() => navigate('/list')}>list</button>
        <button onClick={() => open('a')}>a</button>
        <button onClick={() => open('b')}>b</button>
        <button onClick={() => open(undefined)}>close</button>
        <button onClick={() => openOther('c')}>c</button>
        <button onClick={() => navigate(-1)}>back</button>
      </>
    );
  }
  const start = (route = '/before') => {
    renderWithSession(<Page />, fakeFetch(() => undefined).impl, undefined, route);
    const user = userEvent.setup();
    return async (...steps: string[]) => {
      for (const step of steps) await user.click(screen.getByRole('button', { name: step }));
      return screen.getByTestId('where').textContent;
    };
  };

  it('going back closes the item, however many were looked at, and once more leaves the page', async () => {
    const press = start();
    expect(await press('list', 'a', 'b')).toBe('/list b none');
    expect(await press('back')).toBe('/list none none');
    expect(await press('back')).toBe('/before none none');
  });

  it('closing leaves nothing behind to go back through', async () => {
    const press = start();
    expect(await press('list', 'a', 'b', 'close')).toBe('/list none none');
    expect(await press('back')).toBe('/before none none');
  });

  it('closing what a link opened stays on the page', async () => {
    const press = start('/list?item=a');
    expect(await press('close')).toBe('/list none none');
  });

  it('two lists on a page do not close the item of each other', async () => {
    const press = start('/list');
    expect(await press('a', 'c')).toBe('/list a c');
    expect(await press('close')).toBe('/list none c');
    expect(await press('back')).toBe('/list a none');
  });
});
