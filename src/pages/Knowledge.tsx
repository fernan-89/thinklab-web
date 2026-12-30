import { useState } from 'react';
import { ARTICLE_ACTIONS, knowledgeApi, type ArticleAction, type ArticleInput } from '../api/services';
import { ARTICLE_STATUSES, ARTICLE_VISIBILITIES, type Article, type ArticleStatus, type ArticleVisibility, type AuditEntry } from '../api/types';
import { useSession } from '../auth/session';
import { AuditTrail, DetailPanel } from '../components/Detail';
import { ProblemBanner, StatusBadge } from '../components/Feedback';
import { filled, FormCard, SelectField, TextArea, TextField } from '../components/Form';
import { byId, ItemTable } from '../components/ItemTable';
import { SelectFilter } from '../components/SelectFilter';
import { LoadMore, Shown } from '../components/Shown';
import { Ids, StepForm } from '../components/Ticket';
import { ifAllowed } from '../errors';
import { when } from '../format';
import { useI18n } from '../i18n';
import { isId, parseIds, short } from '../ids';
import { useAction } from '../useAction';
import { useAsync } from '../useAsync';
import { useList } from '../useList';
import { useSelectedItem } from '../useSelectedItem';

/** Keywords typed with commas or one per line; the service trims and lower-cases them, here only the empty ones are dropped. */
export function parseKeywords(text: string): string[] {
  return text.split(/[,\n]/).map((word) => word.trim()).filter(Boolean);
}

export function KnowledgePage() {
  const { t, locale, enumValue } = useI18n();
  const { api } = useSession();
  const knowledge = knowledgeApi(api);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<ArticleStatus>();
  const [visibility, setVisibility] = useState<ArticleVisibility>();
  const [keyword, setKeyword] = useState('');
  const [problem, setProblem] = useState('');
  const [selectedId, setSelectedId] = useSelectedItem();
  const [creating, setCreating] = useState(false);

  const text = q.trim();
  const list = useList(
    (part) => knowledge.list({
      q: text || undefined, status, visibility, keyword: keyword.trim() || undefined,
      problemId: isId(problem.trim()) ? problem.trim() : undefined,
    }, part),
    [text, status, visibility, keyword, problem],
  );

  return (
    <section>
      <div className="page-head">
        <h1>{t('nav.knowledge')}</h1>
        <button type="button" className="primary" onClick={() => setCreating(true)} disabled={creating}>{t('kb.new')}</button>
      </div>
      <p className="muted">{t('kb.intro')}</p>
      {creating && (
        <ArticleForm
          onCancel={() => setCreating(false)}
          onSaved={(article) => { setCreating(false); setSelectedId(article.id); list.reload(); }}
        />
      )}
      <div className="filters">
        <input type="search" aria-label={t('kb.search')} placeholder={t('kb.searchPlaceholder')} value={q} onChange={(e) => setQ(e.target.value)} />
        <SelectFilter label={t('common.status')} any={t('common.allStatuses')} options={ARTICLE_STATUSES} text={enumValue} value={status} onChange={setStatus} />
        <SelectFilter label={t('kb.visibility')} any={t('kb.anyAudience')} options={ARTICLE_VISIBILITIES} text={enumValue} value={visibility} onChange={setVisibility} />
        <input type="search" aria-label={t('kb.keyword')} placeholder={t('kb.keyword')} value={keyword} onChange={(e) => setKeyword(e.target.value)} />
        <input type="search" aria-label={t('kb.aboutProblem')} placeholder={t('kb.aboutProblemId')} value={problem} onChange={(e) => setProblem(e.target.value)} />
        <Shown list={list} />
      </div>
      <ProblemBanner error={list.error} />
      <div className="split">
        <ItemTable label={t('nav.knowledge')} items={list.data} empty={t('kb.empty')} loading={list.loading} rowKey={byId} openId={selectedId} onOpen={setSelectedId} columns={[
          { head: t('kb.article'), cell: (article) => article.title },
          { head: t('common.status'), cell: (article) => <StatusBadge status={article.status} /> },
          { head: t('kb.audience'), cell: (article) => <StatusBadge status={article.visibility} /> },
          { head: t('kb.version'), cell: (article) => article.version },
          { head: t('common.category'), cell: (article) => article.category ?? <span className="muted">-</span> },
          { head: t('kb.updated'), cell: (article) => when(article.updatedAt, locale) },
        ]} />
        {selectedId && <ArticleDetail key={selectedId} id={selectedId} onClose={() => setSelectedId(undefined)} onChanged={list.reload} onOpen={setSelectedId} />}
      </div>
      <LoadMore list={list} />
    </section>
  );
}

function ArticleForm({ article, onSaved, onCancel }: { article?: Article; onSaved: (article: Article) => void; onCancel: () => void }) {
  const { t } = useI18n();
  const { api } = useSession();
  const [title, setTitle] = useState(article?.title ?? '');
  const [body, setBody] = useState(article?.body ?? '');
  const [category, setCategory] = useState(article?.category ?? '');
  const [keywords, setKeywords] = useState((article?.keywords ?? []).join(', '));
  const [visibility, setVisibility] = useState<ArticleVisibility>(article?.visibility ?? 'PUBLIC');
  const [problems, setProblems] = useState((article?.relatedProblemIds ?? []).join(' '));
  const [incidents, setIncidents] = useState((article?.relatedIncidentIds ?? []).join(' '));
  const ready = filled(title, body);
  const [relatedProblems, relatedIncidents] = [problems, incidents].map((text) => parseIds(text, (bad) => t('itsm.notAnId', { id: bad })));

  async function save() {
    const knowledge = knowledgeApi(api);
    const input: ArticleInput = {
      title: title.trim(), body: body.trim(), category: category.trim() || undefined, keywords: parseKeywords(keywords), visibility,
      relatedProblemIds: relatedProblems.ids ?? [], relatedIncidentIds: relatedIncidents.ids ?? [],
    };
    if (article) {
      await knowledge.update(article.id, input);
      onSaved(await knowledge.retrieve(article.id));
    } else {
      onSaved(await knowledge.create(input));
    }
  }

  return (
    <FormCard label={article ? t('kb.edit') : t('kb.new')} submitLabel={t('common.save')} ready={ready} check={() => relatedProblems.error ?? relatedIncidents.error} onSubmit={save} onCancel={onCancel}>
      <TextField label={t('itsm.title')} value={title} onChange={setTitle} maxLength={200} />
      <TextArea label={t('kb.text')} value={body} onChange={setBody} maxLength={20000} rows={8} />
      <TextField label={t('common.category')} value={category} onChange={setCategory} maxLength={60} />
      <TextField label={t('kb.keywordsInput')} value={keywords} onChange={setKeywords} />
      <SelectField label={t('kb.audienceInput')} value={visibility} onChange={setVisibility} options={['PUBLIC', 'INTERNAL']} text={(value) => t(value === 'PUBLIC' ? 'kb.publicOption' : 'kb.internalOption')} />
      <TextArea label={t('kb.relatedProblems')} value={problems} onChange={setProblems} />
      <TextArea label={t('kb.relatedIncidents')} value={incidents} onChange={setIncidents} />
    </FormCard>
  );
}

type Pending = 'return' | 'edit' | undefined;

function ArticleDetail({ id, onClose, onChanged, onOpen }: { id: string; onClose: () => void; onChanged: () => void; onOpen: (id: string) => void }) {
  const { t, locale, action: actionLabel } = useI18n();
  const { api } = useSession();
  const knowledge = knowledgeApi(api);
  const detail = useAsync<{ article: Article; versions: Article[] | undefined; trail: AuditEntry[] | undefined }>(async () => {
    const article = await knowledge.retrieve(id);
    return { article, versions: await ifAllowed(knowledge.versions(id)), trail: await ifAllowed(knowledge.auditLog(id)) };
  }, [id]);
  const [pending, setPending] = useState<Pending>();
  const [comment, setComment] = useState('');

  const article = detail.data?.article;

  const { run, busy, error } = useAction(() => { detail.reload(); onChanged(); });
  /** Moves the item on: once it is done, the step that was open and what was typed in it go away. */
  const finish = (action: () => Promise<unknown>) => run(async () => {
    await action();
    setPending(undefined);
    setComment('');
  });

  const newVersion = () => run(async () => {
    const created = await knowledge.newVersion(id);
    onOpen(created.id);
  });

  return (
    <DetailPanel label={t('kb.detail')} title={article?.title ?? t('kb.article')} error={detail.error ?? error} onClose={onClose}>
      {article && (
        <>
          <p>
            <StatusBadge status={article.status} /> <StatusBadge status={article.visibility} /> <span className="muted">{t('kb.versionOf', { version: article.version })}</span>
          </p>
          {article.status === 'DRAFT' && article.reviewComment && (
            <div className="banner" role="status"><strong>{t('itsm.sentBack')}</strong> {article.reviewComment}</div>
          )}
          <div className="article-body">{article.body}</div>
          <dl>
            {article.category && <><dt>{t('common.category')}</dt><dd>{article.category}</dd></>}
            <dt>{t('kb.keywords')}</dt><dd>{article.keywords.length === 0 ? t('itsm.none') : article.keywords.join(', ')}</dd>
            {article.authorId && <><dt>{t('kb.writtenBy')}</dt><dd><code>{article.authorId.length > 12 ? short(article.authorId) : article.authorId}</code></dd></>}
            {article.reviewerId && <><dt>{t('kb.reviewedBy')}</dt><dd><code>{article.reviewerId.length > 12 ? short(article.reviewerId) : article.reviewerId}</code></dd></>}
            {article.publishedAt && <><dt>{t('kb.published')}</dt><dd>{when(article.publishedAt, locale)}</dd></>}
            {article.relatedProblemIds && <><dt>{t('nav.problems')}</dt><dd><Ids ids={article.relatedProblemIds} /></dd></>}
            {article.relatedIncidentIds && <><dt>{t('nav.incidents')}</dt><dd><Ids ids={article.relatedIncidentIds} /></dd></>}
          </dl>

          {detail.data?.trail && (
            <>
              <div className="actions" aria-label={t('itsm.actions')}>
                {ARTICLE_ACTIONS[article.status].map(({ action, label }) => (
                  <button key={action} type="button" disabled={busy} onClick={() => void finish(() => knowledge.control(id, action as ArticleAction))}>{actionLabel(label)}</button>
                ))}
                {article.status === 'DRAFT' && <button type="button" disabled={busy} onClick={() => setPending('edit')}>{t('common.edit')}</button>}
                {article.status === 'IN_REVIEW' && <button type="button" disabled={busy} onClick={() => setPending('return')}>{t('kb.returnForChanges')}</button>}
                {article.status === 'PUBLISHED' && <button type="button" disabled={busy} onClick={() => void newVersion()}>{t('kb.newVersion')}</button>}
              </div>

              {pending === 'edit' && (
                <ArticleForm article={article} onCancel={() => setPending(undefined)} onSaved={() => { setPending(undefined); detail.reload(); onChanged(); }} />
              )}
              {pending === 'return' && (
                <StepForm label={t('kb.returnArticle')} submitLabel={t('common.return')} ready={filled(comment)} busy={busy} onSubmit={() => void finish(() => knowledge.returnForChanges(id, comment.trim()))} onCancel={() => setPending(undefined)}>
                  <TextArea label={t('kb.whatChange')} value={comment} onChange={setComment} maxLength={1000} />
                </StepForm>
              )}
            </>
          )}

          {detail.data?.versions && detail.data.versions.length > 1 && (
            <>
              <h3>{t('kb.versions')}</h3>
              <ul>
                {detail.data.versions.map((version) => (
                  <li key={version.id}>
                    {version.id === id ? <strong>{t('kb.versionNumber', { version: version.version })}</strong> : <button type="button" className="link" onClick={() => onOpen(version.id)}>{t('kb.versionNumber', { version: version.version })}</button>}
                    {' '}<StatusBadge status={version.status} />
                  </li>
                ))}
              </ul>
            </>
          )}

          {detail.data?.trail && <AuditTrail entries={detail.data.trail} />}
        </>
      )}
    </DetailPanel>
  );
}
