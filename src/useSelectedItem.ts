import { useCallback } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';

const PARAMETER = 'item';

/** The address of a page with one of its items open. */
export const itemPath = (page: string, id: string) => `${page}?${PARAMETER}=${encodeURIComponent(id)}`;

/**
 * The item a page has open, kept in the address: a link opens it and a reload keeps it.
 * Opening one is one step back, whatever number of items is looked at in a row: going back closes the item, and once more leaves the page. That is how the detail over the list is left on a phone.
 * A page with two lists that open items gives a `parameter` to the second.
 */
export function useSelectedItem(parameter: string = PARAMETER): [string | undefined, (id: string | undefined) => void] {
  const [parameters, setParameters] = useSearchParams();
  const navigate = useNavigate();
  // The entry of the history that opening an item added; an item opened by a link or by a reload in another tab has none to go back to.
  const added = (useLocation().state as { opened?: string } | null)?.opened;
  const selected = parameters.get(parameter) ?? undefined;
  const select = useCallback((id: string | undefined) => {
    if (id === selected) return;
    if (!id && added === parameter) {
      navigate(-1);
      return;
    }
    const opens = id !== undefined && selected === undefined;
    setParameters((current) => {
      const next = new URLSearchParams(current);
      if (id) next.set(parameter, id);
      else next.delete(parameter);
      return next;
    }, { replace: !opens, state: opens ? { opened: parameter } : added ? { opened: added } : null });
  }, [added, navigate, parameter, selected, setParameters]);
  return [selected, select];
}
