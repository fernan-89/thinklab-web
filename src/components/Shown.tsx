import { useI18n } from '../i18n';
import type { MessageKey } from '../i18n/en';
import type { ListState } from '../useList';

/** How many of a list are on the screen, and that there are more when there are. A list that is not newest first says it without "most recent". */
export function Shown({ list, count, text = 'common.shown', newestFirst = true }: {
  list: Pick<ListState<unknown>, 'data' | 'loading' | 'more'>; count?: number; text?: MessageKey; newestFirst?: boolean;
}) {
  const { t } = useI18n();
  const shown = count ?? list.data?.length ?? 0;
  return <span className="muted">{list.loading ? t('common.loading') : t(list.more ? (newestFirst ? 'common.newestAndMore' : 'common.shownAndMore') : text, { count: shown })}</span>;
}

/** The button that adds the next part of a list, while there is one. */
export function LoadMore({ list }: { list: Pick<ListState<unknown>, 'loadMore' | 'loadingMore'> }) {
  const { t } = useI18n();
  if (!list.loadMore) return null;
  return <p><button type="button" disabled={list.loadingMore} onClick={list.loadMore}>{list.loadingMore ? t('common.loading') : t('common.loadMore')}</button></p>;
}

/** Under a table that shows the first ones of something longer: that there are more. */
export function AndMore({ page, newestFirst = true }: { page: { items: unknown[]; more: boolean } | undefined; newestFirst?: boolean }) {
  const { t } = useI18n();
  if (!page?.more) return null;
  return <p className="muted small">{t(newestFirst ? 'common.newestAndMore' : 'common.shownAndMore', { count: page.items.length })}</p>;
}
