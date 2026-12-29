import { useCallback, useEffect, useRef, useState } from 'react';
import type { Page, Part } from './api/client';

export interface ListState<T> {
  data: T[] | undefined;
  error: Error | undefined;
  loading: boolean;
  /** There is more than what `data` has. */
  more: boolean;
  /** Adds the next part to `data`; absent when there is none, or when the service has no way to give it. */
  loadMore: (() => void) | undefined;
  loadingMore: boolean;
  /** Reads the list again, as far as it had been read. */
  reload: () => void;
}

type Load<T> = (part: Part) => Promise<Page<T>>;

/** The most a service gives in one part (service kit ADR-018). */
const LARGEST_PART = 500;

const toError = (failure: unknown) => (failure instanceof Error ? failure : new Error(String(failure)));

const joined = <T>(page: Page<T>, next: Page<T>): Page<T> => ({ ...next, items: [...page.items, ...next.items] });

/** The whole list, part by part: for what is only right with all of it, such as a graph. */
export async function everyPart<T>(load: Load<T>): Promise<Page<T>> {
  let page = await load({ limit: LARGEST_PART });
  while (page.next !== undefined) page = joined(page, await load({ limit: LARGEST_PART, cursor: page.next }));
  return page;
}

/** Runs `load` for the first part of a list on mount and whenever `deps` change, and for the next one when asked; a stale answer never overwrites a newer one. */
export function useList<T>(load: Load<T>, deps: unknown[]): ListState<T> {
  const [page, setPage] = useState<Page<T>>();
  const [error, setError] = useState<Error>();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [tick, setTick] = useState(0);
  const latest = useRef(0);
  const shown = useRef(0);
  const wanted = useRef(0);

  const show = (next: Page<T>) => {
    shown.current = next.items.length;
    setPage(next);
    setError(undefined);
  };

  useEffect(() => {
    const request = ++latest.current;
    const atLeast = wanted.current;
    wanted.current = 0;
    setLoading(true);
    setLoadingMore(false);
    (async () => {
      let read = await load({});
      while (read.next !== undefined && read.items.length < atLeast) read = joined(read, await load({ cursor: read.next }));
      return read;
    })().then(
      (read) => {
        if (request !== latest.current) return;
        show(read);
        setLoading(false);
      },
      (failure: unknown) => {
        if (request !== latest.current) return;
        setError(toError(failure));
        setLoading(false);
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => {
    wanted.current = shown.current;
    setTick((t) => t + 1);
  }, []);

  const cursor = page?.next;
  const loadMore = () => {
    if (page === undefined || cursor === undefined) return;
    const request = latest.current;
    setLoadingMore(true);
    load({ cursor }).then(
      (next) => {
        if (request !== latest.current) return;
        show(joined(page, next));
        setLoadingMore(false);
      },
      (failure: unknown) => {
        if (request !== latest.current) return;
        setError(toError(failure));
        setLoadingMore(false);
      },
    );
  };

  return { data: page?.items, error, loading, more: page?.more ?? false, loadMore: cursor === undefined || loading ? undefined : loadMore, loadingMore, reload };
}
