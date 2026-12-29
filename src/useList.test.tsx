import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Page, Part } from './api/client';
import { everyPart, useList } from './useList';

/** A list in parts of two, whose items can change between one part and the next, like the store behind a service. */
function store(items: string[]) {
  const asked: Part[] = [];
  let failing = false;
  return {
    asked,
    set: (next: string[]) => { items = next; },
    fail: (next: boolean) => { failing = next; },
    load: async (part: Part): Promise<Page<string>> => {
      asked.push(part);
      if (failing) throw new Error('down');
      const limit = part.limit ?? 2;
      const start = part.cursor === undefined ? 0 : items.indexOf(part.cursor) + 1;
      const given = items.slice(start, start + limit);
      const more = start + limit < items.length;
      return { items: given, more, next: more ? given.at(-1) : undefined };
    },
  };
}

describe('useList', () => {
  it('starts with the first part, adds the next ones when asked, and has nothing to ask for at the end', async () => {
    const list = store(['a', 'b', 'c', 'd', 'e']);
    const { result } = renderHook(() => useList(list.load, []));
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.data).toEqual(['a', 'b']));
    expect(result.current.more).toBe(true);

    list.set(['new', 'a', 'b', 'c', 'd', 'e']);
    act(() => result.current.loadMore!());
    expect(result.current.loadingMore).toBe(true);
    await waitFor(() => expect(result.current.data).toEqual(['a', 'b', 'c', 'd']));
    act(() => result.current.loadMore!());
    await waitFor(() => expect(result.current.data).toEqual(['a', 'b', 'c', 'd', 'e']));

    expect(result.current.more).toBe(false);
    expect(result.current.loadMore).toBeUndefined();
    expect(result.current.loadingMore).toBe(false);
  });

  it('reads as far as it had read when it is read again, and starts over when what is asked for changes', async () => {
    const list = store(['a', 'b', 'c', 'd', 'e', 'f']);
    const { result, rerender } = renderHook(({ filter }) => useList(list.load, [filter]), { initialProps: { filter: 'x' } });
    await waitFor(() => expect(result.current.data).toEqual(['a', 'b']));
    act(() => result.current.loadMore!());
    await waitFor(() => expect(result.current.data).toHaveLength(4));

    list.set(['a', 'c', 'd', 'e', 'f']);
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.data).toEqual(['a', 'c', 'd', 'e']));

    rerender({ filter: 'y' });
    await waitFor(() => expect(result.current.data).toEqual(['a', 'c']));
  });

  it('keeps what it has when the next part cannot be read, says why, and can be asked again', async () => {
    const list = store(['a', 'b', 'c']);
    const { result } = renderHook(() => useList(list.load, []));
    await waitFor(() => expect(result.current.data).toEqual(['a', 'b']));

    list.fail(true);
    act(() => result.current.loadMore!());
    await waitFor(() => expect(result.current.error?.message).toBe('down'));
    expect(result.current.data).toEqual(['a', 'b']);

    list.fail(false);
    act(() => result.current.loadMore!());
    await waitFor(() => expect(result.current.data).toEqual(['a', 'b', 'c']));
    expect(result.current.error).toBeUndefined();
  });

  it('drops a part that arrives after the list was asked for again', async () => {
    const answers: ((page: Page<string>) => void)[] = [];
    const { result, rerender } = renderHook(({ filter }) => useList(() => new Promise<Page<string>>((resolve) => { answers.push(resolve); }), [filter]), { initialProps: { filter: 'x' } });
    await act(async () => answers[0]({ items: ['a'], more: true, next: 'a' }));
    act(() => result.current.loadMore!());
    rerender({ filter: 'y' });
    await act(async () => answers[2]({ items: ['z'], more: false }));
    await act(async () => answers[1]({ items: ['b'], more: false }));

    expect(result.current.data).toEqual(['z']);
    expect(result.current.loadingMore).toBe(false);
  });
});

describe('everyPart', () => {
  it('reads to the end, in the largest parts', async () => {
    const items = Array.from({ length: 1001 }, (_, i) => `i${i}`);
    const list = store(items);

    await expect(everyPart(list.load)).resolves.toEqual({ items, more: false, next: undefined });
    expect(list.asked).toEqual([{ limit: 500 }, { limit: 500, cursor: 'i499' }, { limit: 500, cursor: 'i999' }]);
  });
});
