// Rehearsal only, never merged: the built app with invented data behind it, the same for every build.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
const ORG = '11111111-2222-3333-4444-555555555555';
export const ME = '0a0a0a0a-0000-4000-8000-000000000001';
const ANA = 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb';
const ASSET = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
const at = (day, hour = 12) => new Date(Date.UTC(2026, 11, day, hour)).toISOString();
const base = (id, over) => ({ id, organisationId: ORG, createdAt: at(1), updatedAt: at(28), ...over });
const many = (names, make) => names.map((name, i) => make(name, i));
const trail = [
  { occurredAt: at(1), action: 'INITIATED', executor: 'ana', toStatus: 'ACTIVE', detail: 'Registro criado.' },
  { occurredAt: at(20), action: 'UPDATED', executor: 'ana', fromStatus: 'ACTIVE', toStatus: 'ACTIVE', detail: 'Limites revistos.' },
];
const NAMES = ['Banco de pedidos', 'Arquivos do financeiro', 'E-mail', 'Intranet', 'Folha de pagamento', 'Site institucional', 'Controle de acesso', 'Backup externo', 'Relatórios', 'Telefonia', 'Impressoras', 'Loja virtual'];
const comments = [{ commentId: 'c1', author: ANA, text: 'Sem link desde as nove da manhã.', internal: false, createdAt: at(28, 13) }, { commentId: 'c2', author: ME, text: 'Fonte trocada, em observação.', internal: true, createdAt: at(28, 14) }];
const stages = [{ requiredApprovals: 1, eligibleApproverIds: [ME] }, { requiredApprovals: 1, eligibleApproverIds: [ANA] }];
const pick = (list, i) => list[i % list.length];
const lists = {
  'it-capacity-registry': many(NAMES, (name, i) => base(`p${i}`, { name, assetId: ASSET, metric: pick(['DISK', 'MEMORY', 'CPU'], i), limit: 100, warnPercent: 70, criticalPercent: 90, windowDays: 30, horizonDays: 30, reportEveryHours: 24, status: i === 4 ? 'PAUSED' : 'ACTIVE', level: i === 4 ? 'PAUSED' : pick(['OK', 'WARNING', 'CRITICAL'], i), utilisationPercent: i === 4 ? undefined : 60 + (i * 7) % 40, stale: i === 2, forecast: pick(['WITHIN_HORIZON', 'STABLE', 'BEYOND_HORIZON'], i), daysToLimit: 4 + i, projectedExhaustionAt: at(31), lastValue: 60, lastMeasuredAt: at(28) })),
  'it-backup-registry': many(NAMES, (name, i) => base(`p${i}`, { name, assetId: ASSET, frequencyHours: 24, rpoHours: 48, rtoMinutes: 120, retentionDays: 30, status: 'ACTIVE', protection: pick(['OK', 'OVERDUE', 'FAILED'], i), protectedUntil: at(30), restoreTest: pick(['NOT_REQUIRED', 'OK', 'OVERDUE'], i), lastSuccessAt: at(27) })),
  'it-patch-registry': many(NAMES, (name, i) => base(`p${i}`, { name, assetId: ASSET, criticalDays: 2, highDays: 7, mediumDays: 30, lowDays: 90, status: 'ACTIVE', compliance: pick(['COMPLIANT', 'NON_COMPLIANT'], i), openFindings: i, overdueFindings: i % 2, waivedFindings: 0 })),
  'it-dr-registry': many(NAMES, (name, i) => base(`p${i}`, { name, assetId: ASSET, strategy: 'WARM_STANDBY', rtoMinutes: 120, rpoMinutes: 30, testEveryDays: 90, status: 'ACTIVE', readiness: pick(['READY', 'NEVER_TESTED'], i), nextExerciseDueAt: at(30), lastExerciseAt: at(3), lastOutcome: 'SUCCEEDED' })),
  'it-license-registry': many(NAMES, (name, i) => base(`p${i}`, { product: name, unit: 'USER', entitled: 100, warnPercent: 90, reportEveryHours: 24, status: 'ACTIVE', level: pick(['OK', 'WARNING'], i), usagePercent: 60 + i, available: 40 - i, stale: false, lastInUse: 60 + i, lastMeasuredAt: at(28) })),
  'it-cloud-cost': many(NAMES, (name, i) => base(`p${i}`, { name, provider: pick(['AWS', 'AZURE'], i), externalId: '123456789012', currency: 'BRL', monthlyBudget: 3100, warnPercent: 80, reportEveryHours: 24, status: 'ACTIVE', month: '2026-12', level: pick(['OK', 'WARNING'], i), spent: 1240.5 + i, projected: 2100, usedPercent: 40.02, stale: false, lastReportedAt: at(28) })),
  'it-ipam': many(NAMES, (name, i) => base(`p${i}`, { name, cidr: `10.20.${i}.0/24`, network: `10.20.${i}.0`, broadcast: `10.20.${i}.255`, prefix: 24, vlan: 100 + i, warnPercent: 80, status: 'ACTIVE', level: 'OK', used: 3 + i, usable: 254, free: 251 - i, usedPercent: 1.18 })),
  'it-health-monitoring': many(NAMES, (name, i) => base(`p${i}`, { name, type: 'HTTP', target: 'https://intranet.exemplo.test/health', intervalSeconds: 60, timeoutMillis: 5000, failureThreshold: 3, successThreshold: 1, status: 'ACTIVE', health: pick(['UP', 'DOWN'], i), consecutiveFailures: i % 2, lastCheckedAt: at(28), lastLatencyMillis: 14, lastError: i % 2 ? 'timeout' : undefined, lastStateChangeAt: at(27) })),
  'it-cloud-inventory': many(NAMES, (name, i) => base(`p${i}`, { accountId: 'a1', provider: 'AWS', externalId: `i-0abc${i}`, name, kind: 'COMPUTE', region: 'us-east-1', state: 'RUNNING', tags: { ambiente: 'producao' }, presence: pick(['PRESENT', 'MISSING'], i), firstSeenAt: at(1), lastSeenAt: at(28) })),
  'it-procurement': many(NAMES, (name, i) => base(`p${i}`, { reference: `PO-2026-${100 + i}`, vendorId: 'v1', requesterId: ANA, currency: 'BRL', total: 15100 + i, expectedOn: '2026-12-31', status: pick(['ORDERED', 'PENDING_APPROVAL', 'DRAFT', 'APPROVED'], i), fulfilment: i % 4 ? 'NOT_ORDERED' : 'PARTIAL', late: i === 0, orderedAt: at(5), lines: [{ lineNo: 1, category: 'HARDWARE', item: 'LAP-14', quantity: 10, unitPrice: 1500, received: 4, remaining: 6 }, { lineNo: 2, category: 'SOFTWARE', item: 'OFFICE-E3', quantity: 5, unitPrice: 20, received: 0, remaining: 5 }] })),
  'it-asset-registry': many(NAMES, (name, i) => base(`p${i}`, { name: `Servidor ${name}`, category: 'NETWORK_DEVICE', serialNumber: `SN-${i}`, status: pick(['READY', 'DEPLOYED', 'MAINTENANCE'], i), specifications: { memória: '64 GB' } })),
  'consumable-inventory': many(NAMES, (name, i) => base(`p${i}`, { sku: `SKU-${i}`, name: `Peça ${name}`, unit: 'un', onHand: i, reorderLevel: 4, belowReorderLevel: i < 4, status: 'ACTIVE' })),
  'it-incident-management': many(['Switch do 3º andar sem link', 'E-mail fora do ar', 'Impressora do RH não imprime', 'VPN cai a cada dez minutos', 'Lentidão no sistema de pedidos', 'Tela azul no notebook da recepção', 'Sem sinal de Wi-Fi na sala 4', 'Erro ao gerar boletos', 'Telefone sem linha', 'Acesso negado à pasta do projeto', 'Relatório diário não chegou', 'Site lento'], (title, i) => base(`p${i}`, { requesterId: ANA, title, description: 'Começou às nove da manhã, no terceiro andar inteiro.', impact: 'HIGH', urgency: pick(['HIGH', 'LOW'], i), priority: pick(['P1', 'P3'], i), status: pick(['IN_PROGRESS', 'NEW', 'RESOLVED', 'ON_HOLD'], i), assigneeId: i % 2 ? undefined : ME, affectedAssetIds: [ASSET], relatedChangeIds: [], reopenCount: i % 3, holdReason: i % 4 === 3 ? 'Esperando a peça' : undefined, response: { dueAt: at(28, 10), state: 'MET' }, resolution: { dueAt: at(28, 14), state: pick(['PENDING', 'BREACHED'], i) }, comments: i === 1 ? [] : comments })),
  'it-problem-management': many(NAMES, (name, i) => base(`p${i}`, { title: `Falhas repetidas: ${name}`, description: 'Três incidentes no mês.', priority: 'P2', status: pick(['UNDER_INVESTIGATION', 'NEW', 'RESOLVED'], i), assigneeId: ME, relatedIncidentIds: [ANA], relatedChangeIds: [], affectedAssetIds: [ASSET], rootCause: i ? undefined : 'Fonte com defeito', reopenCount: 0, comments: comments.map(({ internal, ...c }) => c) })),
  'it-knowledge-base': many(NAMES, (name, i) => base(`p${i}`, { articleKey: `k${i}`, version: 2, title: `Como reiniciar: ${name}`, body: 'Desligue, espere dez segundos e ligue de novo.', category: 'Operação', keywords: ['reiniciar'], visibility: 'PUBLIC', status: pick(['PUBLISHED', 'DRAFT', 'IN_REVIEW'], i), authorId: ME, reviewerId: ANA, publishedAt: at(10), relatedProblemIds: [], relatedIncidentIds: [ANA] })),
  'it-service-request': many(NAMES, (name, i) => base(`p${i}`, { requesterId: ANA, catalogItemId: 'k1', catalogItemCode: 'NOTEBOOK', catalogItemName: `Notebook para ${name}`, answers: { modelo: '14 polegadas' }, status: pick(['PENDING_APPROVAL', 'IN_FULFILMENT', 'RETURNED', 'SUBMITTED'], i), assigneeId: ME, fulfilment: { dueAt: at(31), state: 'PENDING' }, returnReason: i % 4 === 2 ? 'Falta o modelo' : undefined, comments })),
  'workflow-approval': many(NAMES, (name, i) => base(`p${i}`, { subjectType: 'ChangeRequest', subjectId: `${String(i).padStart(8, '0')}-1111-4111-8111-aaaaaaaaaaaa`, requesterId: ANA, policyId: 'q1', requiredApprovals: 1, eligibleApproverIds: [ME], currentStage: 2, stages, status: pick(['PENDING', 'APPROVED'], i), decisions: [{ approverId: ME, outcome: 'APPROVE', comment: 'de acordo', decidedAt: at(20), stage: 1 }] })),
  'it-external-ticketing': many(NAMES, (name, i) => base(`p${i}`, { connectionId: 'c1', subjectType: 'INCIDENT', subjectId: `${String(i).padStart(8, '0')}-1111-4111-8111-aaaaaaaaaaaa`, externalId: `ITSM-${i}`, externalUrl: `https://exemplo.atlassian.net/browse/ITSM-${i}`, status: pick(['LINKED', 'FAILED'], i), lastPushedStatus: 'IN_PROGRESS', syncedComments: 2, lastSyncedAt: at(28), lastDirection: 'OUTBOUND', lastError: i % 2 ? 'HTTP 503' : undefined })),
  'it-topology-graph': many(['Loja', 'Banco', 'Servidor'], (label, i) => base(`p${i}`, { nodeType: 'APPLICATION', externalId: `n${i}`, label, status: 'ACTIVE' })),
  'compliance-audit-ledger': many(NAMES, (name, i) => ({ id: `p${i}`, organisationId: ORG, sequence: i + 1, occurredAt: at(20), recordedAt: at(20), source: 'web', actor: 'ana', action: 'ASSET_UPDATED', resourceType: 'asset', resourceId: ASSET, detail: name, recordedBy: 'svc', previousHash: 'a', hash: 'b' })),
  'it-discovery': many(NAMES, (name, i) => base(`p${i}`, { source: 'manual', externalKey: `host-${i}`, name, status: pick(['DISCOVERED', 'UNDER_REVIEW'], i), rawAttributes: { so: 'linux' }, firstSeenAt: at(1), lastSeenAt: at(28) })),
  'it-alerting': many(NAMES, (name, i) => base(`p${i}`, { ruleId: 'r1', checkId: 'p1', checkName: name, status: pick(['OPEN', 'RESOLVED'], i), openedAt: at(27), resolvedAt: i % 2 ? at(28) : undefined, incidentId: i % 3 ? 'i1' : undefined, lastError: 'timeout', reopenCount: i % 3, notices: [], alertClass: 'AVAILABILITY', component: i % 2 ? 'NETWORK' : undefined })),
  'it-install-kit': [],
};
const agreements = many(NAMES, (name, i) => base(`p${i}`, { vendorId: 'v1', kind: 'WARRANTY', reference: `GAR-${i} ${name}`, assetId: ASSET, startsOn: '2026-01-01', endsOn: '2026-12-31', noticeDays: 30, autoRenew: false, status: 'ACTIVE', standing: pick(['IN_FORCE', 'EXPIRING'], i), daysToEnd: 3 }));
const parts = {
  'it-capacity-registry/v1/sample': [{ id: 's1', policyId: 'p0', value: 60, measuredAt: at(28), reportedBy: 'agente-1', reportedAt: at(28) }],
  'it-backup-registry/v1/run': [{ id: 'r1', policyId: 'p0', kind: 'BACKUP', outcome: 'SUCCEEDED', startedAt: at(27), finishedAt: at(27), durationMinutes: 20, reportedBy: 'agente-1', reportedAt: at(27) }],
  'it-patch-registry/v1/finding': [{ id: 'f1', policyId: 'p0', patchRef: 'KB5030211', severity: 'HIGH', announcedAt: at(6), status: 'PENDING', dueAt: at(13), overdue: true, reportedBy: 'scanner', reportedAt: at(6) }],
  'it-dr-registry/v1/exercise': [{ id: 'e1', planId: 'p0', kind: 'FAILOVER', outcome: 'SUCCEEDED', startedAt: at(3), finishedAt: at(3), durationMinutes: 60, dataLossMinutes: 5, reportedBy: 'ana', reportedAt: at(3) }],
  'it-license-registry/v1/usage': [{ id: 'u1', licenseId: 'p0', inUse: 60, measuredAt: at(28), reportedBy: 'inventario', reportedAt: at(28) }],
  'it-cloud-cost/v1/cost': [{ id: 'k1', accountId: 'p0', day: '2026-12-28', amount: 102.37, reportedBy: 'faturamento', reportedAt: at(28) }],
  'it-ipam/v1/allocation': [{ id: 'l1', organisationId: ORG, subnetId: 'p0', ip: '10.20.0.1', hostname: 'gw-matriz', status: 'ALLOCATED', createdAt: at(1), updatedAt: at(1) }],
  'it-vendor-registry/v1/agreement': agreements,
  'it-vendor-registry/v1': [base('v1', { name: 'Fornecedor Exemplo', category: 'HARDWARE', status: 'ACTIVE' })],
  'it-health-monitoring/v1/summary': { total: 12, up: 6, down: 6, unknown: 0, paused: 0 },
  'it-cloud-inventory/v1/summary': { total: 12, byProvider: { AWS: 12 }, byKind: { COMPUTE: 12 }, byState: { RUNNING: 12 }, byPresence: { PRESENT: 6, MISSING: 6 } },
  'it-procurement/v1/summary': { total: 12, late: 1, byStatus: { ORDERED: 3, PENDING_APPROVAL: 3, DRAFT: 3, APPROVED: 3 } },
  'it-procurement/v1/band': [{ id: 'b1', organisationId: ORG, currency: 'BRL', fromAmount: 0, policyId: 'q1', createdBy: 'ana', createdAt: at(1) }],
  'it-external-ticketing/v1/connection': [base('c1', { name: 'Jira da empresa', provider: 'JIRA', baseUrl: 'https://exemplo.atlassian.net', secretRef: 'JIRA_AUTH', secretConfigured: true, webhookSecretRef: 'JIRA_HOOK', webhookSecretConfigured: false, integrationActor: 'jira', projectKey: 'ITSM', outboundStatus: {}, inboundActions: {}, status: 'ACTIVE' })],
  'it-service-request/v1/catalog': [base('k1', { code: 'NOTEBOOK', name: 'Notebook', description: 'Um notebook novo.', category: 'Equipamento', fields: [{ key: 'modelo', label: 'Modelo', required: true }], fulfilmentTargetHours: 72, status: 'PUBLISHED' })],
  'workflow-approval/v1/policy': [base('q1', { name: 'Mudança em produção', requiredApprovals: 1, eligibleApproverIds: [ME], stages })],
  'it-topology-graph/v1/edge': [{ id: 'g1', organisationId: ORG, relationshipType: 'DEPENDS_ON', sourceNodeId: 'p0', targetNodeId: 'p1', status: 'ACTIVE' }, { id: 'g2', organisationId: ORG, relationshipType: 'RUNS_ON', sourceNodeId: 'p1', targetNodeId: 'p2', status: 'ACTIVE' }],
  'it-alerting/v1/rule': [base('r1', { name: 'Tudo', impact: 'HIGH', urgency: 'MEDIUM', requesterId: 'u1', status: 'ACTIVE', reopenWithinMinutes: 30, alertClass: 'AVAILABILITY' })],
  'it-alerting/v1/window': [base('w1', { name: 'Atualizações', status: 'ACTIVE', startsAt: at(29), endsAt: at(30) })],
  'subscription-billing/v1/current': base('s1', { planCode: 'PRO', status: 'ACTIVE' }),
  'subscription-billing/v1/plan': [base('l1', { code: 'PRO', name: 'Profissional', entitlements: { assets: 500 }, status: 'ACTIVE' })],
  'it-install-kit/v1/stick-definition': { kitCount: 0, systems: [] },
  'it-install-kit/v1/install-report': [],
};
export function answer(path) {
  const p = path.replace(/^\/api\//, '').replace(/\/retrieve$/, '');
  if (p.endsWith('/audit-log')) return trail;
  if (p.endsWith('/promises')) return [];
  if (p.endsWith('/history')) return trail.map((e, i) => ({ ...e, quantity: i ? 5 : 0, balanceAfter: 9, reason: e.detail }));
  if (p.endsWith('/results')) return [{ at: at(28), ok: true, statusCode: 200, latencyMillis: 14 }];
  if (p.endsWith('/receipt')) return [{ lineNo: 1, deliveryRef: 'NF-100', quantity: 4, receivedAt: at(20), reportedBy: 'doca' }];
  if (p.endsWith('/versions')) return [lists['it-knowledge-base'][0], { ...lists['it-knowledge-base'][1], version: 1, status: 'RETIRED' }];
  if (p.endsWith('/blast-radius')) return { nodeId: 'p0', maxHops: 3, direction: 'UPSTREAM', impactedNodes: [{ nodeId: 'p1', nodeType: 'APPLICATION', externalId: 'n1', label: 'Banco', hops: 1, direction: 'UPSTREAM' }] };
  if (p.includes('subscription-billing') && !(p in parts)) return { feature: 'assets', allowed: true, limit: 500, source: 'SUBSCRIPTION', planCode: 'PRO' };
  if (p in parts) return parts[p];
  const [service, , ...rest] = p.split('/');
  if (rest.length === 0) return lists[service];
  if (rest.length === 1) return lists[service]?.find((item) => item.id === rest[0]);
  return parts[`${service}/v1/${rest[0]}`]?.find((item) => item.id === rest[1]);
}
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.png': 'image/png' };
export const missing = new Set();
export const serve = (folder, port) => createServer((request, response) => {
  const path = new URL(request.url, 'http://x').pathname;
  if (path.startsWith('/api/')) {
    const body = answer(path);
    if (body === undefined) missing.add(`${request.method} ${path}`);
    response.writeHead(body === undefined ? 404 : 200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify(body ?? { title: 'Not Found' }));
    return;
  }
  const file = join(folder, path);
  const real = existsSync(file) && statSync(file).isFile() ? file : join(folder, 'index.html');
  response.writeHead(200, { 'Content-Type': types[extname(real)] ?? 'application/octet-stream' });
  response.end(readFileSync(real));
}).listen(port);
