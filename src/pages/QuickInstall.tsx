import { useMemo, useState } from 'react';
import { installKitApi } from '../api/services';
import { useSession } from '../auth/session';
import { Empty, ProblemBanner, StatusBadge } from '../components/Feedback';
import { byId, ItemTable } from '../components/ItemTable';
import { Tiles } from '../components/RegisterPage';
import { SelectFilter } from '../components/SelectFilter';
import { AndMore } from '../components/Shown';
import { KIT_RULES, KNOWN_LIMITS, QUICK_INSTALL_REPO, QUICK_INSTALL_VERSION, SYSTEMS, type Family, type Lang, type Role } from '../quickinstall/kits';
import { when } from '../format';
import { useI18n } from '../i18n';
import { useAsync } from '../useAsync';

const FAMILIES: Family[] = ['Windows', 'Linux', 'Recovery'];
const ROLES: Role[] = ['Workstation', 'Server', 'Tool'];
const LANGUAGES: Lang[] = ['EN', 'PT'];

/** What this organisation has registered with the it-install-kit service: its kits, the stick they make up, and the latest install reports. */
function Organisation() {
  const { t, locale } = useI18n();
  const { api } = useSession();
  const service = installKitApi(api);
  const kits = useAsync(() => service.kits(), []);
  const definition = useAsync(() => service.stickDefinition(), []);
  const reports = useAsync(() => service.reports({}, { limit: 10 }), []);
  const names = new Map((kits.data ?? []).map((kit) => [kit.id, kit.name]));
  const error = kits.error ?? definition.error ?? reports.error;

  return (
    <section aria-label={t('quickinstall.yourOrg')}>
      <h2>{t('quickinstall.yourOrg')}</h2>
      <p className="muted">{t('quickinstall.orgIntro')}</p>
      <ProblemBanner error={error} />
      {kits.loading ? <p className="muted">{t('common.loading')}</p> : (kits.data ?? []).length === 0 ? <Empty>{t('quickinstall.noKit')}</Empty> : (
        <>
          <p>{definition.data ? t('quickinstall.definition', { kits: definition.data.kitCount, systems: definition.data.systems.length }) : ''}</p>
          <ItemTable label={t('quickinstall.registered')} items={kits.data} rowKey={byId} columns={[
            { head: t('quickinstall.kit'), cell: (kit) => kit.name },
            { head: t('quickinstall.system'), cell: (kit) => kit.systemId },
            { head: t('quickinstall.language'), cell: (kit) => kit.language },
            { head: t('quickinstall.machineClass'), cell: (kit) => kit.machineClass },
            { head: t('quickinstall.revision'), cell: (kit) => kit.revision },
            { head: t('common.status'), cell: (kit) => <StatusBadge status={kit.status} /> },
          ]} />
        </>
      )}
      {(reports.data?.items ?? []).length > 0 && (
        <>
          <h3>{t('quickinstall.latestReports')}</h3>
          <ItemTable label={t('quickinstall.reports')} items={reports.data?.items.slice(0, 10)} rowKey={byId} columns={[
            { head: t('audit.col.when'), cell: (report) => when(report.occurredAt, locale) ?? '-' },
            { head: t('quickinstall.kit'), cell: (report) => names.get(report.kitId) ?? report.kitId },
            { head: t('quickinstall.revisionRun'), cell: (report) => report.kitRevision },
            { head: t('quickinstall.addOnColumn'), cell: (report) => report.addOnVersion },
            { head: t('quickinstall.outcome'), cell: (report) => <StatusBadge status={report.outcome} /> },
            { head: t('quickinstall.warnings'), cell: (report) => report.warnings },
          ]} />
          <AndMore page={reports.data} />
        </>
      )}
    </section>
  );
}

/** The Quick Install module: what the add-on's Ventoy stick can install (bundled, sanitised data) and what this organisation has registered (the it-install-kit service). */
export function QuickInstallPage() {
  const { t, label: optionLabel } = useI18n();
  const [family, setFamily] = useState<Family>();
  const [role, setRole] = useState<Role>();
  const [lang, setLang] = useState<Lang>();

  const shown = useMemo(
    () => SYSTEMS.filter((s) => (!family || s.family === family) && (!role || s.role === role) && (!lang || s.languages.includes(lang))),
    [family, role, lang],
  );
  const count = (f: Family) => SYSTEMS.filter((s) => s.family === f).length;

  return (
    <section className="page-quickinstall">
      <div className="page-head">
        <h1>{t('nav.quickInstall')}</h1>
        <a href={QUICK_INSTALL_REPO} target="_blank" rel="noreferrer">{t('quickinstall.addOn', { version: QUICK_INSTALL_VERSION })}</a>
      </div>
      <p className="muted">
        {t('quickinstall.intro')}
      </p>
      <Tiles tiles={FAMILIES.map((f) => [optionLabel(f), count(f)])} />
      <div className="filters">
        <SelectFilter label={t('quickinstall.family')} any={t('quickinstall.anyFamily')} options={FAMILIES} text={optionLabel} value={family} onChange={setFamily} />
        <SelectFilter label={t('quickinstall.role')} any={t('quickinstall.anyRole')} options={ROLES} text={optionLabel} value={role} onChange={setRole} />
        <SelectFilter label={t('quickinstall.language')} any={t('quickinstall.anyLanguage')} options={LANGUAGES} text={(l) => optionLabel(l === 'EN' ? 'English (EN-US)' : 'Portuguese (PT-BR)')} value={lang} onChange={setLang} />
      </div>
      <ItemTable label={t('nav.quickInstall')} items={shown} empty={t('quickinstall.noSystem')} rowKey={byId} columns={[
        { head: t('quickinstall.system'), cell: (s) => <><strong>{s.name}</strong>{s.note && <div className="muted">{optionLabel(s.note)}</div>}</> },
        { head: t('quickinstall.family'), cell: (s) => optionLabel(s.family) },
        { head: t('quickinstall.role'), cell: (s) => optionLabel(s.role) },
        { head: t('quickinstall.languages'), cell: (s) => s.languages.join(' / ') },
        { head: t('quickinstall.editions'), cell: (s) => s.editions?.join(', ') ?? '-' },
        { head: t('quickinstall.includes'), cell: (s) => s.includes.map((item) => optionLabel(item)).join('; ') },
      ]} />
      <Organisation />
      <h2>{t('quickinstall.howItWorks')}</h2>
      <ul>{KIT_RULES.map((r) => <li key={r}>{optionLabel(r)}</li>)}</ul>
      <h2>{t('quickinstall.knownLimits')}</h2>
      <ul>{KNOWN_LIMITS.map((r) => <li key={r}>{optionLabel(r)}</li>)}</ul>
    </section>
  );
}
