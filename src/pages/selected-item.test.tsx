import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { fakeFetch, renderWithSession } from '../test-utils';
import { itemPath } from '../useSelectedItem';

beforeEach(() => sessionStorage.clear());

describe('a link to one item', () => {
  it.each([
    ['/backups', 'it-backup-registry/v1/x1/retrieve'],
    ['/recovery', 'it-dr-registry/v1/x1/retrieve'],
    ['/patches', 'it-patch-registry/v1/x1/retrieve'],
    ['/capacity', 'it-capacity-registry/v1/x1/retrieve'],
    ['/cloud-inventory', 'it-cloud-inventory/v1/x1/retrieve'],
    ['/vendors', 'it-vendor-registry/v1/agreement/x1/retrieve'],
    ['/licenses', 'it-license-registry/v1/x1/retrieve'],
    ['/procurement', 'it-procurement/v1/x1/retrieve'],
  ])('opens it on %s', async (page, read) => {
    const { impl, calls } = fakeFetch((r) => (r.url.pathname.includes('/x1/') ? undefined : { body: r.url.pathname.includes('/summary/') ? { byPresence: {}, byState: {}, byProvider: {}, byKind: {}, byStatus: {} } : [] }));
    renderWithSession(<App />, impl, undefined, itemPath(page, 'x1'));

    await waitFor(() => expect(calls.map((call) => call.url.pathname)).toContain(`/api/${read}`));
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
  });

  it('writes an id with other characters safely', () => {
    expect(itemPath('/backups', 'a b&c')).toBe('/backups?item=a%20b%26c');
  });
});
