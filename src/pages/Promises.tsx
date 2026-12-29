import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ProblemError } from '../api/client';
import { PROMISE_REGISTRIES, promisesApi, type PromiseRegistry } from '../api/services';
import { NOTICE_CODES, type RegistryPromise } from '../api/types';
import { useSession } from '../auth/session';
import { hasMessage, useI18n } from '../i18n';
import { itemPath } from '../useSelectedItem';

/** How many of a registry are shown before asking for the rest. */
const SHOWN = 10;

/**
 * What one registry said. `absent` is the gateway saying that it has no route to it, which is how an edition that does not start a registry shows: there is
 * nothing to warn about. `failed` is any other refusal or silence, and then nobody knows whether something is broken there.
 */
type Answer = { state: 'loading' } | { state: 'absent' } | { state: 'failed' } | { state: 'answered'; broken: RegistryPromise[]; capped: boolean };

/** Reads every registry at once and keeps each answer as it arrives, so a slow one never holds the others. */
function useBrokenPromises() {
  const { api } = useSession();
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [readAt, setReadAt] = useState<Date>();
  const latest = useRef(0);

  const read = useCallback(() => {
    const run = ++latest.current;
    setAnswers(Object.fromEntries(PROMISE_REGISTRIES.map((registry) => [registry.domain, { state: 'loading' }])));
    const reads = PROMISE_REGISTRIES.map(async (registry) => {
      const answer = await promisesApi(api).broken(registry).then(
        (read): Answer => ({ state: 'answered', ...read }),
        (failure: unknown): Answer => ({ state: failure instanceof ProblemError && failure.errorCode === 'ERR-GTW-00404' ? 'absent' : 'failed' }),
      );
      if (run === latest.current) setAnswers((current) => ({ ...current, [registry.domain]: answer }));
    });
    void Promise.all(reads).then(() => {
      if (run === latest.current) setReadAt(new Date());
    });
  }, [api]);

  useEffect(() => {
    read();
    // An answer that arrives after the page is left has nowhere to go.
    return () => { latest.current++; };
  }, [read]);

  return { answers, readAt, read };
}

export function PromisesPage() {
  const { t, locale } = useI18n();
  const { answers, readAt, read } = useBrokenPromises();
  const inState = (state: Answer['state']) => PROMISE_REGISTRIES.filter((registry) => (answers[registry.domain]?.state ?? 'loading') === state);
  const names = (registries: PromiseRegistry[]) => new Intl.ListFormat(locale).format(registries.map((registry) => t(registry.name)));
  const brokenOf = (registry: PromiseRegistry) => {
    const answer = answers[registry.domain];
    return answer?.state === 'answered' ? answer : { broken: [], capped: false };
  };

  const loading = inState('loading');
  const failed = inState('failed');
  const answered = inState('answered');
  const notices = answered.flatMap((registry) => brokenOf(registry).broken.filter(isNotice).map((promise) => ({ registry, promise })));
  const groups = answered.map((registry) => ({ registry, broken: brokenOf(registry).broken.filter((promise) => !isNotice(promise)), capped: brokenOf(registry).capped }));
  const withSomething = groups.filter((group) => group.broken.length > 0);
  const quiet = groups.filter((group) => group.broken.length === 0).map((group) => group.registry);
  const total = groups.reduce((sum, group) => sum + group.broken.length, 0);

  return (
    <section>
      <div className="page-head">
        <h1>{t('nav.promises')}</h1>
        <button type="button" onClick={read} disabled={loading.length > 0}>{t('promises.refresh')}</button>
      </div>
      <p className="muted" role="status">
        {loading.length > 0
          ? t('promises.reading', { read: PROMISE_REGISTRIES.length - loading.length, all: PROMISE_REGISTRIES.length })
          : t('promises.total', { broken: total, notices: notices.length, time: readAt ? readAt.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) : '' })}
      </p>

      {failed.length > 0 && <div className="banner banner-warn" role="alert">{t('promises.noAnswer', { registries: names(failed) })}</div>}
      {loading.length === 0 && answered.length > 0 && total === 0 && (
        <div className="banner banner-ok">{failed.length > 0 ? t('promises.nothingInThese', { registries: names(answered) }) : t('promises.nothing')}</div>
      )}
      {loading.length === 0 && answered.length === 0 && failed.length === 0 && <p className="empty">{t('promises.noRegistry')}</p>}

      {withSomething.map(({ registry, broken, capped }) => <RegistryGroup key={registry.domain} registry={registry} promises={broken} capped={capped} />)}

      {notices.length > 0 && (
        <section aria-label={t('promises.soon')}>
          <h2>{t('promises.soon')} <span className="muted">{notices.length}</span></h2>
          <PromiseList items={notices} />
        </section>
      )}

      {total > 0 && quiet.length > 0 && <p className="muted small">{t('promises.nothingIn', { registries: names(quiet) })}</p>}
    </section>
  );
}

/** About to happen, not broken yet. The registry reports it as broken because somebody has to act; here it is told apart. */
const isNotice = (promise: RegistryPromise) => promise.code !== undefined && NOTICE_CODES.includes(promise.code);

function RegistryGroup({ registry, promises, capped }: { registry: PromiseRegistry; promises: RegistryPromise[]; capped: boolean }) {
  const { t } = useI18n();
  return (
    <section aria-label={t(registry.name)}>
      <h2><Link to={registry.page}>{t(registry.name)}</Link> <span className="promise-count">{capped ? t('promises.orMore', { count: promises.length }) : promises.length}</span></h2>
      <PromiseList items={promises.map((promise) => ({ registry, promise }))} />
    </section>
  );
}

function PromiseList({ items }: { items: { registry: PromiseRegistry; promise: RegistryPromise }[] }) {
  const { t, locale } = useI18n();
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, SHOWN);
  return (
    <>
      <ul className="promises">
        {shown.map(({ registry, promise }) => (
          <li key={promise.id}>
            <Link to={itemPath(registry.page, promise.id)}>{promise.name}</Link>
            <span>{reasonOf(promise.code, t)}</span>
            <span className="muted small">{t('promises.updated', { when: new Date(promise.changedAt).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }) })}</span>
          </li>
        ))}
      </ul>
      {items.length > shown.length && <button type="button" className="link" onClick={() => setAll(true)}>{t('promises.showAll', { count: items.length })}</button>}
    </>
  );
}

/** The fixed code of the registry in words; one this app does not know yet is shown as it came, without the underscores. */
function reasonOf(code: string | undefined, t: ReturnType<typeof useI18n>['t']): string {
  const key = `promises.code.${code}`;
  return hasMessage(key) ? t(key) : (code ?? '').replace(/_/g, ' ').toLowerCase();
}
