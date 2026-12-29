import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

const PARAMETER = 'item';

/** The address of a page with one of its items open. */
export const itemPath = (page: string, id: string) => `${page}?${PARAMETER}=${encodeURIComponent(id)}`;

/** The item a page has open, kept in the address: a link opens it, a reload keeps it, and going back returns to the screen before it. */
export function useSelectedItem(): [string | undefined, (id: string | undefined) => void] {
  const [parameters, setParameters] = useSearchParams();
  const select = useCallback((id: string | undefined) => {
    // Replaces the entry: opening ten items in a row must not take ten steps back to leave the page.
    setParameters((current) => {
      const next = new URLSearchParams(current);
      if (id) next.set(PARAMETER, id);
      else next.delete(PARAMETER);
      return next;
    }, { replace: true });
  }, [setParameters]);
  return [parameters.get(PARAMETER) ?? undefined, select];
}
