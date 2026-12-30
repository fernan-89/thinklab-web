import { cloudInventoryApi } from '../api/services';
import { RESOURCE_KINDS, RESOURCE_PRESENCES, RESOURCE_PROVIDERS, RESOURCE_STATES, type CloudResource } from '../api/types';
import { useSession } from '../auth/session';
import { DetailPanel, type DetailProps } from '../components/Detail';
import { Empty, StatusBadge } from '../components/Feedback';
import { RegisterPage } from '../components/RegisterPage';
import { when } from '../format';
import { useI18n } from '../i18n';
import { useAsync } from '../useAsync';

export function CloudInventoryPage() {
  const { t, locale, enumValue } = useI18n();
  const { api } = useSession();
  const inventory = cloudInventoryApi(api);
  return (
    <RegisterPage
      title={t('nav.cloudInventory')}
      intro={t('cloudinv.intro')}
      summary={{
        load: () => inventory.summary(),
        tiles: (summary) => {
          // The service leaves out what it has none of.
          const count = (counted: number | undefined) => summary && (counted ?? 0);
          return [
            [t('cloudinv.missing'), count(summary?.byPresence.MISSING)], [t('cloudinv.present'), count(summary?.byPresence.PRESENT)], [t('cloudinv.gone'), count(summary?.byPresence.GONE)],
            ['AWS', count(summary?.byProvider.AWS)], ['Azure', count(summary?.byProvider.AZURE)], [t('common.total'), summary?.total],
          ];
        },
      }}
      load={(filter: Parameters<typeof inventory.list>[0]) => inventory.list(filter)}
      filters={[
        { name: 'provider', label: t('integrations.provider'), any: t('cloudcosts.anyProvider'), options: RESOURCE_PROVIDERS },
        { name: 'kind', label: t('ops.kind'), any: t('vendors.anyKind'), options: RESOURCE_KINDS, text: enumValue },
        { name: 'state', label: t('cloudinv.state'), any: t('cloudinv.anyState'), options: RESOURCE_STATES, text: enumValue },
        { name: 'presence', label: t('cloudinv.presence'), any: t('cloudinv.anyPresence'), options: RESOURCE_PRESENCES, text: enumValue },
      ]}
      table={t('cloudinv.resources')}
      empty={t('cloudinv.noResources')}
      columns={[
        { head: t('common.name'), cell: (resource) => resource.name },
        { head: t('integrations.provider'), cell: (resource) => resource.provider },
        { head: t('ops.kind'), cell: (resource) => enumValue(resource.kind) },
        { head: t('cloudinv.region'), cell: (resource) => resource.region },
        { head: t('cloudinv.state'), cell: (resource) => enumValue(resource.state) },
        { head: t('cloudinv.presence'), cell: (resource) => <StatusBadge status={resource.presence} /> },
        { head: t('cloudinv.lastSeen'), cell: (resource) => when(resource.lastSeenAt, locale) },
      ]}
      detail={(props) => <ResourceDetail key={props.id} {...props} />}
    />
  );
}

function ResourceDetail({ id, onClose }: DetailProps) {
  const { t, locale, enumValue } = useI18n();
  const { api } = useSession();
  const detail = useAsync<CloudResource>(() => cloudInventoryApi(api).retrieve(id), [id]);
  const resource = detail.data;
  const tags = resource ? Object.entries(resource.tags) : [];

  return (
    <DetailPanel label={t('cloudinv.detail')} title={resource?.name ?? t('cloudinv.fallback')} error={detail.error} onClose={onClose}>
      {resource && (
        <>
          <p><StatusBadge status={resource.presence} /> <StatusBadge status={resource.state} /></p>
          <dl>
            <dt>{t('cloudinv.providerId')}</dt><dd className="code">{resource.externalId}</dd>
            <dt>{t('integrations.provider')}</dt><dd>{t('cloudinv.providerText', { provider: resource.provider, kind: enumValue(resource.kind).toLowerCase(), region: resource.region })}</dd>
            <dt>{t('cloudcosts.account')}</dt><dd className="code">{resource.accountId}</dd>
            <dt>{t('cloudinv.firstSeen')}</dt><dd>{when(resource.firstSeenAt, locale)}</dd>
            <dt>{t('cloudinv.lastSeen')}</dt><dd>{when(resource.lastSeenAt, locale)}</dd>
            <dt>{t('cloudinv.lastChanged')}</dt><dd>{when(resource.updatedAt, locale)}</dd>
          </dl>
          <h3>{t('cloudinv.tags')}</h3>
          {tags.length === 0 ? <Empty>{t('cloudinv.noTags')}</Empty> : (
            <dl aria-label={t('cloudinv.tags')}>
              {tags.map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}
            </dl>
          )}
        </>
      )}
    </DetailPanel>
  );
}
