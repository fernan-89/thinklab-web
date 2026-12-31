import type { MessageKey } from '../i18n/en';
import type { ApiClient, Part } from './client';
import type {
  Asset, AssetCategory, AssetStatus, AuditEntry, BlastRadius, ChainIntegrity, DiscoveredItem, DiscoveredItemStatus, Entitlement, LedgerEntry,
  CheckStatus, CheckType, Health, HealthCheck, HealthSummary, ProbeResult,
  PatchCompliance, PatchFinding, PatchPolicy, PatchPolicyInput, FindingStatus, WaiverReason,
  Agreement, AgreementInput, AgreementKind, AgreementStanding, AgreementStatus, AgreementUpdate, Vendor, VendorCategory, VendorInput, VendorStatus,
  AllocationInput, AllocationStatus, IpAllocation, Subnet, SubnetInput, SubnetLevel, SubnetStatus,
  License, LicenseInput, LicenseLevel, LicenseUnit, UsageReport,
  CloudAccount, CloudAccountInput, CloudProvider, CostCurrency, CostLevel, CostReport,
  CapacityForecast, CapacityLevel, CapacityMetric, CapacityPolicy, CapacityPolicyInput, CapacitySample,
  BackupPolicy, BackupPolicyInput, OrderFulfilment, OrderReceipt, OrderStatus, OrderSummary, PurchaseOrder, PurchaseOrderInput, CloudResource, ResourceKind, ResourcePresence, ResourceProvider, ResourceState, ResourceSummary, BackupRun, ExerciseKind, ExerciseOutcome, PolicyStatus, Protection, Readiness, RecoveryExercise, RecoveryExerciseInput, RecoveryPlan,
  RecoveryPlanInput, RunKind, RunOutcome,
  Alert, AlertClass, ApprovalBand, ApprovalBandInput, AlertComponent, AlertRule, AlertRuleInput, AlertStatus, Evaluation, MaintenanceWindow, MaintenanceWindowInput,
  Connection, ConnectionCheck, ConnectionProvider, LinkStatus, LinkSubjectType, TicketLink,
  ApprovalPolicy, ApprovalRequest, ApprovalStage, ApprovalStatus, CatalogField, CatalogItem, CatalogItemStatus, Incident, IncidentImpact, IncidentPriority, IncidentStatus, Article, ArticleStatus, ArticleVisibility, Plan, PlanStatus, Problem, ProblemPriority, ProblemStatus, RequestStatus, ServiceRequest, Subscription,
  StockEntry, StockItem, StockStatus,
  TopologyEdge, TopologyNode, TraversalDirection,
  RegistryPromise,
  AccessKey, CreatedAccessKey,
  InstallKit, InstallKitFamily, InstallKitStatus, InstallOutcome, InstallReport, StickDefinition,
} from './types';

const ASSETS = '/it-asset-registry/v1';
const DISCOVERY = '/it-discovery/v1';
const TOPOLOGY = '/it-topology-graph/v1';
const AUTH = '/party-authentication/v1';
const LEDGER = '/compliance-audit-ledger/v1';
const BILLING = '/subscription-billing/v1';
const STOCK = '/consumable-inventory/v1';
const APPROVALS = '/workflow-approval/v1';
const INCIDENTS = '/it-incident-management/v1';
const REQUESTS = '/it-service-request/v1';
const PROBLEMS = '/it-problem-management/v1';
const KNOWLEDGE = '/it-knowledge-base/v1';
const CONNECTOR = '/it-external-ticketing/v1';
const HEALTH = '/it-health-monitoring/v1';

export type AssetAction = 'ready' | 'deploy' | 'maintenance' | 'decommission';

/** The Asset FSM (mirrors Asset.AssetStatus.canTransitionTo); the API stays the authority, this only hides illegal buttons. */
export const ASSET_ACTIONS: Record<AssetStatus, { action: AssetAction; label: string }[]> = {
  PROVISIONED: [{ action: 'ready', label: 'Mark ready' }, { action: 'decommission', label: 'Decommission' }],
  READY: [{ action: 'deploy', label: 'Deploy' }, { action: 'decommission', label: 'Decommission' }],
  DEPLOYED: [
    { action: 'maintenance', label: 'Start maintenance' },
    { action: 'ready', label: 'Return to ready' },
    { action: 'decommission', label: 'Decommission' },
  ],
  MAINTENANCE: [
    { action: 'deploy', label: 'Redeploy' },
    { action: 'ready', label: 'Return to ready' },
    { action: 'decommission', label: 'Decommission' },
  ],
  DECOMMISSIONED: [],
};

export interface SessionTokens {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  refreshToken: string;
}

export const authApi = (api: ApiClient) => ({
  signIn: (organisationId: string, email: string, password: string) =>
    api.post<SessionTokens>(`${AUTH}/session/initiate`, { organisationId, email, password }),
});

/** The access keys of the person who is signed in. The key itself comes only in the answer that creates it. */
export const accessKeyApi = (api: ApiClient) => ({
  create: (name: string) => api.post<CreatedAccessKey>(`${AUTH}/access-key/initiate`, { name }),
  list: (part?: Part) => api.getPage<AccessKey>(`${AUTH}/access-key/retrieve`, {}, part),
  cancel: (id: string) => api.put(`${AUTH}/access-key/${id}/control/revoke`),
});

export const assetApi = (api: ApiClient) => ({
  create: (body: { name: string; category: AssetCategory; serialNumber: string; specifications: Record<string, string> }) =>
    api.post<Asset>(`${ASSETS}/initiate`, body),
  /** `search` is looked for in the name and in the serial number, by the service. */
  list: (filter: { status?: AssetStatus; category?: AssetCategory; search?: string }, part?: Part) => api.getPage<Asset>(`${ASSETS}/retrieve`, filter, part),
  retrieve: (id: string) => api.get<Asset>(`${ASSETS}/${id}/retrieve`),
  auditLog: (id: string) => api.get<AuditEntry[]>(`${ASSETS}/${id}/audit-log/retrieve`),
  control: (id: string, action: AssetAction) => api.put(`${ASSETS}/${id}/control/${action}`),
});

export const discoveryApi = (api: ApiClient) => ({
  list: (filter: { status?: DiscoveredItemStatus; source?: string; category?: AssetCategory }, part?: Part) =>
    api.getPage<DiscoveredItem>(`${DISCOVERY}/retrieve`, filter, part),
  claim: (id: string) => api.put(`${DISCOVERY}/${id}/review/claim`),
  reviewUpdate: (id: string, update: { suggestedCategory?: AssetCategory; matchedAssetId?: string }) =>
    api.put(`${DISCOVERY}/${id}/review/update`, update),
  ignore: (id: string) => api.put(`${DISCOVERY}/${id}/control/ignore`),
  promote: (id: string) => api.put<DiscoveredItem>(`${DISCOVERY}/${id}/control/promote`),
});

export const topologyApi = (api: ApiClient) => ({
  nodes: (filter: { nodeType?: string; status?: string }, part?: Part) => api.getPage<TopologyNode>(`${TOPOLOGY}/retrieve`, filter, part),
  edges: (filter: { relationshipType?: string; nodeId?: string; status?: string }, part?: Part) =>
    api.getPage<TopologyEdge>(`${TOPOLOGY}/edge/retrieve`, filter, part),
  blastRadius: (nodeId: string, direction: TraversalDirection, maxHops: number) =>
    api.get<BlastRadius>(`${TOPOLOGY}/${nodeId}/blast-radius/retrieve`, { direction, maxHops }),
});

export const ledgerApi = (api: ApiClient) => ({
  list: (filter: { actor?: string; resourceType?: string; resourceId?: string }, limit = 200) =>
    api.getFirst<LedgerEntry>(`${LEDGER}/retrieve`, filter, limit),
  verify: () => api.get<ChainIntegrity>(`${LEDGER}/integrity-check/evaluate`),
});

export const billingApi = (api: ApiClient) => ({
  current: () => api.get<Subscription>(`${BILLING}/current/retrieve`),
  plans: (status?: PlanStatus) => api.get<Plan[]>(`${BILLING}/plan/retrieve`, { status }),
  evaluate: (feature: string) => api.get<Entitlement>(`${BILLING}/entitlement/evaluate`, { feature }),
});

export type StockMovement = 'receive' | 'issue' | 'adjust';

export const stockApi = (api: ApiClient) => ({
  list: (status?: StockStatus, part?: Part) => api.getPage<StockItem>(`${STOCK}/retrieve`, { status }, part),
  lowStock: (part?: Part) => api.getPage<StockItem>(`${STOCK}/low-stock/retrieve`, {}, part),
  retrieve: (id: string) => api.get<StockItem>(`${STOCK}/${id}/retrieve`),
  history: (id: string) => api.get<StockEntry[]>(`${STOCK}/${id}/history/retrieve`),
  create: (body: { sku: string; name: string; unit: string; reorderLevel: number; initialQuantity: number }) =>
    api.post<StockItem>(`${STOCK}/initiate`, body),
  receive: (id: string, quantity: number, reason?: string) => api.put(`${STOCK}/${id}/movement/receive`, { quantity, reason }),
  issue: (id: string, quantity: number, reason?: string) => api.put(`${STOCK}/${id}/movement/issue`, { quantity, reason }),
  adjust: (id: string, newQuantity: number, reason: string) => api.put(`${STOCK}/${id}/movement/adjust`, { newQuantity, reason }),
  discontinue: (id: string) => api.put(`${STOCK}/${id}/control/discontinue`),
});

export interface RefreshedSession {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
}

/** The gateway's own session endpoints: the refresh token lives in an HttpOnly cookie, so these take no token from the page (gateway ADR-025). */
export const sessionApi = (api: ApiClient) => ({
  refresh: () => api.post<RefreshedSession>('/gateway/v1/session/refresh', undefined, { headers: { 'X-Requested-With': 'thinklab-web' } }),
  logout: () => api.post<void>('/gateway/v1/session/logout', undefined, { headers: { 'X-Requested-With': 'thinklab-web' } }),
});

/** Where a federated sign-in starts: the browser is sent to the organisation's identity provider and comes back through the gateway. */
export const ssoLoginUrl = (organisationId: string) => `/api/identity-federation/v1/login/initiate?organisationId=${encodeURIComponent(organisationId)}`;

export const approvalApi = (api: ApiClient) => ({
  policies: () => api.get<ApprovalPolicy[]>(`${APPROVALS}/policy/retrieve`),
  /** A chain is its stages, in order; a person can belong to only one stage. */
  createPolicy: (name: string, stages: ApprovalStage[]) => api.post<ApprovalPolicy>(`${APPROVALS}/policy/initiate`, { name, stages }),
  request: (id: string) => api.get<ApprovalRequest>(`${APPROVALS}/${id}/retrieve`),
  requests: (status?: ApprovalStatus, part?: Part) => api.getPage<ApprovalRequest>(`${APPROVALS}/retrieve`, { status }, part),
  /** The approver inbox: what this approver can decide now, oldest first. */
  inbox: (approverId: string, part?: Part) => api.getPage<ApprovalRequest>(`${APPROVALS}/retrieve`, { pendingFor: approverId }, part),
  /** The decision is cast by the signed-in executor (the X-Executor header), who must be a user id. */
  decide: (id: string, outcome: 'APPROVE' | 'REJECT', comment?: string) =>
    api.put<ApprovalRequest>(`${APPROVALS}/${id}/decision/capture`, { outcome, comment: comment || undefined }),
  cancel: (id: string) => api.put(`${APPROVALS}/${id}/control/cancel`),
  auditLog: (id: string) => api.get<AuditEntry[]>(`${APPROVALS}/${id}/audit-log/retrieve`),
});

export type IncidentAction = 'acknowledge' | 'start' | 'resume' | 'close' | 'cancel';

/** What a person can do next with an incident in each status (mirrors Incident's lifecycle; the API stays the authority). */
export const INCIDENT_ACTIONS: Record<IncidentStatus, { action: IncidentAction; label: string }[]> = {
  NEW: [{ action: 'acknowledge', label: 'Acknowledge' }, { action: 'cancel', label: 'Cancel' }],
  ACKNOWLEDGED: [{ action: 'start', label: 'Start work' }, { action: 'cancel', label: 'Cancel' }],
  IN_PROGRESS: [{ action: 'cancel', label: 'Cancel' }],
  ON_HOLD: [{ action: 'resume', label: 'Resume' }, { action: 'cancel', label: 'Cancel' }],
  RESOLVED: [{ action: 'close', label: 'Close' }],
  CLOSED: [],
  CANCELLED: [],
};

export interface IncidentInput {
  title: string;
  description: string;
  impact: IncidentImpact;
  urgency: IncidentImpact;
  affectedAssetIds?: string[];
  relatedChangeIds?: string[];
}

export const incidentApi = (api: ApiClient) => ({
  list: (filter: { status?: IncidentStatus; priority?: IncidentPriority; assigneeId?: string; openOnly?: boolean }, part?: Part) =>
    api.getPage<Incident>(`${INCIDENTS}/retrieve`, { status: filter.status, priority: filter.priority, assigneeId: filter.assigneeId, openOnly: filter.openOnly ? 'true' : undefined }, part),
  retrieve: (id: string) => api.get<Incident>(`${INCIDENTS}/${id}/retrieve`),
  /** The priority is not sent: the service derives it from impact and urgency. */
  create: (body: IncidentInput & { requesterId?: string }) => api.post<Incident>(`${INCIDENTS}/initiate`, body),
  update: (id: string, body: IncidentInput) => api.put(`${INCIDENTS}/${id}/update`, body),
  assign: (id: string, assigneeId: string) => api.put(`${INCIDENTS}/${id}/assignment/update`, { assigneeId }),
  control: (id: string, action: IncidentAction) => api.put(`${INCIDENTS}/${id}/control/${action}`),
  hold: (id: string, reason: string) => api.put(`${INCIDENTS}/${id}/control/hold`, { reason }),
  resolve: (id: string, resolutionCode: string, notes: string) => api.put(`${INCIDENTS}/${id}/control/resolve`, { resolutionCode, notes }),
  reopen: (id: string, reason: string) => api.put(`${INCIDENTS}/${id}/control/reopen`, { reason }),
  comment: (id: string, text: string, internal: boolean) => api.post(`${INCIDENTS}/${id}/comment/initiate`, { text, internal }),
  auditLog: (id: string) => api.get<AuditEntry[]>(`${INCIDENTS}/${id}/audit-log/retrieve`),
});

export type RequestAction = 'start-fulfilment' | 'close' | 'cancel';

/** What a person can do next with a request in each status (mirrors ServiceRequest's lifecycle; the API stays the authority). Fulfil and the approval decision have their own forms. */
export const REQUEST_ACTIONS: Record<RequestStatus, { action: RequestAction; label: string }[]> = {
  SUBMITTED: [{ action: 'start-fulfilment', label: 'Start fulfilment' }, { action: 'cancel', label: 'Cancel' }],
  PENDING_APPROVAL: [{ action: 'cancel', label: 'Cancel' }],
  RETURNED: [{ action: 'cancel', label: 'Cancel' }],
  APPROVED: [{ action: 'start-fulfilment', label: 'Start fulfilment' }, { action: 'cancel', label: 'Cancel' }],
  REJECTED: [],
  IN_FULFILMENT: [{ action: 'cancel', label: 'Cancel' }],
  FULFILLED: [{ action: 'close', label: 'Close' }],
  CLOSED: [],
  CANCELLED: [],
};

export interface CatalogItemInput {
  code?: string;
  name: string;
  description?: string;
  category?: string;
  fields: CatalogField[];
  fulfilmentTargetHours: number;
  approvalPolicyId?: string;
}

export const serviceRequestApi = (api: ApiClient) => ({
  catalog: {
    list: (status?: CatalogItemStatus) => api.get<CatalogItem[]>(`${REQUESTS}/catalog/retrieve`, { status }),
    retrieve: (id: string) => api.get<CatalogItem>(`${REQUESTS}/catalog/${id}/retrieve`),
    create: (body: CatalogItemInput) => api.post<CatalogItem>(`${REQUESTS}/catalog/initiate`, body),
    update: (id: string, body: CatalogItemInput) => api.put(`${REQUESTS}/catalog/${id}/update`, body),
    control: (id: string, action: 'publish' | 'retire') => api.put(`${REQUESTS}/catalog/${id}/control/${action}`),
  },
  list: (filter: { status?: RequestStatus; assigneeId?: string; openOnly?: boolean }, part?: Part) =>
    api.getPage<ServiceRequest>(`${REQUESTS}/retrieve`, { status: filter.status, assigneeId: filter.assigneeId, openOnly: filter.openOnly ? 'true' : undefined }, part),
  retrieve: (id: string) => api.get<ServiceRequest>(`${REQUESTS}/${id}/retrieve`),
  create: (body: { catalogItemId: string; answers: Record<string, string>; requesterId?: string }) => api.post<ServiceRequest>(`${REQUESTS}/initiate`, body),
  assign: (id: string, assigneeId: string) => api.put(`${REQUESTS}/${id}/assignment/update`, { assigneeId }),
  /** The decision is cast by the signed-in executor (the X-Executor header), who must be a user id. */
  decide: (id: string, outcome: 'APPROVE' | 'REJECT' | 'RETURN', comment?: string) =>
    api.put<ServiceRequest>(`${REQUESTS}/${id}/approval/capture`, { outcome, comment: comment || undefined }),
  control: (id: string, action: RequestAction) => api.put(`${REQUESTS}/${id}/control/${action}`),
  /** Replaces the answers of a RETURNED request and starts a new approval (ADR-035). */
  resubmit: (id: string, answers: Record<string, string>) => api.put<ServiceRequest>(`${REQUESTS}/${id}/control/resubmit`, { answers }),
  fulfil: (id: string, notes: string) => api.put(`${REQUESTS}/${id}/control/fulfil`, { notes }),
  comment: (id: string, text: string, internal: boolean) => api.post(`${REQUESTS}/${id}/comment/initiate`, { text, internal }),
  auditLog: (id: string) => api.get<AuditEntry[]>(`${REQUESTS}/${id}/audit-log/retrieve`),
});

export type ProblemAction = 'investigate' | 'known-error' | 'close' | 'cancel';

/** What a person can do next with a problem in each status (mirrors Problem's lifecycle; the API stays the authority). Resolve, reopen and the analysis have their own forms. */
export const PROBLEM_ACTIONS: Record<ProblemStatus, { action: ProblemAction; label: string }[]> = {
  NEW: [{ action: 'investigate', label: 'Start investigation' }, { action: 'cancel', label: 'Cancel' }],
  UNDER_INVESTIGATION: [{ action: 'known-error', label: 'Declare known error' }, { action: 'cancel', label: 'Cancel' }],
  KNOWN_ERROR: [{ action: 'cancel', label: 'Cancel' }],
  RESOLVED: [{ action: 'close', label: 'Close' }],
  CLOSED: [],
  CANCELLED: [],
};

export interface ProblemInput {
  title: string;
  description: string;
  priority: ProblemPriority;
  relatedIncidentIds?: string[];
  relatedChangeIds?: string[];
  affectedAssetIds?: string[];
}

export const problemApi = (api: ApiClient) => ({
  list: (filter: { status?: ProblemStatus; priority?: ProblemPriority; assigneeId?: string; incidentId?: string; openOnly?: boolean }, part?: Part) =>
    api.getPage<Problem>(`${PROBLEMS}/retrieve`, {
      status: filter.status, priority: filter.priority, assigneeId: filter.assigneeId, incidentId: filter.incidentId, openOnly: filter.openOnly ? 'true' : undefined,
    }, part),
  retrieve: (id: string) => api.get<Problem>(`${PROBLEMS}/${id}/retrieve`),
  create: (body: ProblemInput) => api.post<Problem>(`${PROBLEMS}/initiate`, body),
  update: (id: string, body: ProblemInput) => api.put(`${PROBLEMS}/${id}/update`, body),
  assign: (id: string, assigneeId: string) => api.put(`${PROBLEMS}/${id}/assignment/update`, { assigneeId }),
  /** Either field may be left out: it keeps its value. */
  analysis: (id: string, body: { rootCause?: string; workaround?: string }) => api.put(`${PROBLEMS}/${id}/analysis/update`, body),
  control: (id: string, action: ProblemAction) => api.put(`${PROBLEMS}/${id}/control/${action}`),
  resolve: (id: string, resolution: string) => api.put(`${PROBLEMS}/${id}/control/resolve`, { resolution }),
  reopen: (id: string, reason: string) => api.put(`${PROBLEMS}/${id}/control/reopen`, { reason }),
  comment: (id: string, text: string) => api.post(`${PROBLEMS}/${id}/comment/initiate`, { text }),
  auditLog: (id: string) => api.get<AuditEntry[]>(`${PROBLEMS}/${id}/audit-log/retrieve`),
});

export type ArticleAction = 'submit' | 'publish' | 'retire';

/** What a person can do next with an article in each status (mirrors Article's lifecycle; the API stays the authority). Return, edit and new version have their own forms. */
export const ARTICLE_ACTIONS: Record<ArticleStatus, { action: ArticleAction; label: string }[]> = {
  DRAFT: [{ action: 'submit', label: 'Submit for review' }, { action: 'retire', label: 'Retire' }],
  IN_REVIEW: [{ action: 'publish', label: 'Publish' }, { action: 'retire', label: 'Retire' }],
  PUBLISHED: [{ action: 'retire', label: 'Retire' }],
  RETIRED: [],
};

export interface ArticleInput {
  title: string;
  body: string;
  category?: string;
  keywords: string[];
  visibility: ArticleVisibility;
  relatedProblemIds?: string[];
  relatedIncidentIds?: string[];
}

export interface ArticleFilter {
  q?: string;
  status?: ArticleStatus;
  visibility?: ArticleVisibility;
  keyword?: string;
  problemId?: string;
  incidentId?: string;
}

export const knowledgeApi = (api: ApiClient) => ({
  list: (filter: ArticleFilter, part?: Part) => api.getPage<Article>(`${KNOWLEDGE}/retrieve`, { ...filter }, part),
  retrieve: (id: string) => api.get<Article>(`${KNOWLEDGE}/${id}/retrieve`),
  versions: (id: string) => api.get<Article[]>(`${KNOWLEDGE}/${id}/versions/retrieve`),
  create: (body: ArticleInput) => api.post<Article>(`${KNOWLEDGE}/initiate`, body),
  update: (id: string, body: ArticleInput) => api.put(`${KNOWLEDGE}/${id}/update`, body),
  control: (id: string, action: ArticleAction) => api.put(`${KNOWLEDGE}/${id}/control/${action}`),
  /** The reviewer (who must not be the author) sends it back with what to change. */
  returnForChanges: (id: string, comment: string) => api.put(`${KNOWLEDGE}/${id}/control/return`, { comment }),
  /** A new draft version of a published article; the published one keeps serving until the new one is published. */
  newVersion: (id: string) => api.post<Article>(`${KNOWLEDGE}/${id}/version/initiate`),
  auditLog: (id: string) => api.get<AuditEntry[]>(`${KNOWLEDGE}/${id}/audit-log/retrieve`),
});

export interface ConnectionInput {
  name: string;
  provider: ConnectionProvider;
  baseUrl: string;
  /** The NAME of the environment variable that holds the whole Authorization header value (never the value itself). */
  secretRef: string;
  /** The NAME of the environment variable that holds the webhook token. */
  webhookSecretRef: string;
  integrationActor: string;
  /** Jira only. */
  projectKey?: string;
}

export const connectorApi = (api: ApiClient) => ({
  connections: () => api.get<Connection[]>(`${CONNECTOR}/connection/retrieve`),
  createConnection: (body: ConnectionInput) => api.post<Connection>(`${CONNECTOR}/connection/initiate`, body),
  switchConnection: (id: string, action: 'enable' | 'disable') => api.put(`${CONNECTOR}/connection/${id}/control/${action}`),
  checkConnection: (id: string) => api.put<ConnectionCheck>(`${CONNECTOR}/connection/${id}/check/execute`),
  connectionAuditLog: (id: string) => api.get<AuditEntry[]>(`${CONNECTOR}/connection/${id}/audit-log/retrieve`),
  links: (filter: { connectionId?: string; subjectType?: LinkSubjectType; subjectId?: string; status?: LinkStatus }, part?: Part) =>
    api.getPage<TicketLink>(`${CONNECTOR}/retrieve`, {
      connectionId: filter.connectionId, subjectType: filter.subjectType, subjectId: filter.subjectId, status: filter.status,
    }, part),
  linkById: (id: string) => api.get<TicketLink>(`${CONNECTOR}/${id}/retrieve`),
  link: (body: { connectionId: string; subjectType: LinkSubjectType; subjectId: string }) => api.post<TicketLink>(`${CONNECTOR}/initiate`, body),
  sync: (id: string) => api.put<TicketLink>(`${CONNECTOR}/${id}/sync/execute`),
  detach: (id: string) => api.put(`${CONNECTOR}/${id}/control/detach`),
  linkAuditLog: (id: string) => api.get<AuditEntry[]>(`${CONNECTOR}/${id}/audit-log/retrieve`),
});

export interface HealthCheckInput {
  name: string;
  target: string;
  assetId?: string;
  intervalSeconds?: number;
  timeoutMillis?: number;
  expectedStatus?: number;
  failureThreshold?: number;
  successThreshold?: number;
}

export const healthApi = (api: ApiClient) => ({
  list: (filter: { health?: Health; status?: CheckStatus; assetId?: string }) =>
    api.get<HealthCheck[]>(`${HEALTH}/retrieve`, { health: filter.health, status: filter.status, assetId: filter.assetId }),
  summary: () => api.get<HealthSummary>(`${HEALTH}/summary/retrieve`),
  retrieve: (id: string) => api.get<HealthCheck>(`${HEALTH}/${id}/retrieve`),
  create: (body: HealthCheckInput & { type: CheckType }) => api.post<HealthCheck>(`${HEALTH}/initiate`, body),
  update: (id: string, body: HealthCheckInput) => api.put(`${HEALTH}/${id}/update`, body),
  control: (id: string, action: 'pause' | 'resume') => api.put(`${HEALTH}/${id}/control/${action}`),
  run: (id: string) => api.put<HealthCheck>(`${HEALTH}/${id}/check/execute`),
  results: (id: string, limit = 20) => api.getFirst<ProbeResult>(`${HEALTH}/${id}/results/retrieve`, {}, limit),
  auditLog: (id: string) => api.get<AuditEntry[]>(`${HEALTH}/${id}/audit-log/retrieve`),
});

const ALERTING = '/it-alerting/v1';

export const alertingApi = (api: ApiClient) => ({
  rules: () => api.get<AlertRule[]>(`${ALERTING}/rule/retrieve`),
  createRule: (body: AlertRuleInput) => api.post<AlertRule>(`${ALERTING}/rule/initiate`, body),
  controlRule: (id: string, action: 'pause' | 'resume') => api.put(`${ALERTING}/rule/${id}/control/${action}`),
  alerts: (filter: { status?: AlertStatus; checkId?: string; alertClass?: AlertClass; component?: AlertComponent }, part?: Part) =>
    api.getPage<Alert>(`${ALERTING}/retrieve`, { status: filter.status, checkId: filter.checkId, alertClass: filter.alertClass, component: filter.component }, part),
  evaluate: () => api.put<Evaluation>(`${ALERTING}/evaluation/execute`),
  windows: () => api.get<MaintenanceWindow[]>(`${ALERTING}/window/retrieve`),
  createWindow: (body: MaintenanceWindowInput) => api.post<MaintenanceWindow>(`${ALERTING}/window/initiate`, body),
  cancelWindow: (id: string) => api.put(`${ALERTING}/window/${id}/control/cancel`),
});

const BACKUP = '/it-backup-registry/v1';

export const backupApi = (api: ApiClient) => ({
  list: (filter: { status?: PolicyStatus; protection?: Protection }) => api.get<BackupPolicy[]>(`${BACKUP}/retrieve`, { status: filter.status, protection: filter.protection }),
  retrieve: (id: string) => api.get<BackupPolicy>(`${BACKUP}/${id}/retrieve`),
  create: (body: BackupPolicyInput) => api.post<BackupPolicy>(`${BACKUP}/initiate`, body),
  control: (id: string, action: 'pause' | 'resume') => api.put(`${BACKUP}/${id}/control/${action}`),
  runs: (filter: { policyId?: string; kind?: RunKind; outcome?: RunOutcome }, limit = 20) =>
    api.getFirst<BackupRun>(`${BACKUP}/run/retrieve`, { policyId: filter.policyId, kind: filter.kind, outcome: filter.outcome }, limit),
  auditLog: (id: string) => api.get<AuditEntry[]>(`${BACKUP}/${id}/audit-log/retrieve`),
});

const PATCH = '/it-patch-registry/v1';

export const patchApi = (api: ApiClient) => ({
  list: (filter: { status?: PolicyStatus; compliance?: PatchCompliance }) => api.get<PatchPolicy[]>(`${PATCH}/retrieve`, { status: filter.status, compliance: filter.compliance }),
  retrieve: (id: string) => api.get<PatchPolicy>(`${PATCH}/${id}/retrieve`),
  create: (body: PatchPolicyInput) => api.post<PatchPolicy>(`${PATCH}/initiate`, body),
  control: (id: string, action: 'pause' | 'resume') => api.put(`${PATCH}/${id}/control/${action}`),
  findings: (filter: { policyId?: string; status?: FindingStatus }, limit = 50) =>
    api.getFirst<PatchFinding>(`${PATCH}/finding/retrieve`, { policyId: filter.policyId, status: filter.status }, limit),
  waive: (id: string, reason: WaiverReason, until: string) => api.put(`${PATCH}/finding/${id}/control/waive`, { reason, until }),
  unwaive: (id: string) => api.put(`${PATCH}/finding/${id}/control/unwaive`),
  auditLog: (id: string) => api.get<AuditEntry[]>(`${PATCH}/${id}/audit-log/retrieve`),
});

const CAPACITY = '/it-capacity-registry/v1';

export const capacityApi = (api: ApiClient) => ({
  list: (filter: { status?: PolicyStatus; level?: CapacityLevel; forecast?: CapacityForecast; metric?: CapacityMetric }) =>
    api.get<CapacityPolicy[]>(`${CAPACITY}/retrieve`, { status: filter.status, level: filter.level, forecast: filter.forecast, metric: filter.metric }),
  retrieve: (id: string) => api.get<CapacityPolicy>(`${CAPACITY}/${id}/retrieve`),
  create: (body: CapacityPolicyInput) => api.post<CapacityPolicy>(`${CAPACITY}/initiate`, body),
  control: (id: string, action: 'pause' | 'resume') => api.put(`${CAPACITY}/${id}/control/${action}`),
  samples: (filter: { policyId?: string }, limit = 20) => api.getFirst<CapacitySample>(`${CAPACITY}/sample/retrieve`, { policyId: filter.policyId }, limit),
  auditLog: (id: string) => api.get<AuditEntry[]>(`${CAPACITY}/${id}/audit-log/retrieve`),
});

const VENDOR = '/it-vendor-registry/v1';

export const vendorApi = (api: ApiClient) => ({
  vendors: (filter: { status?: VendorStatus; category?: VendorCategory }) => api.get<Vendor[]>(`${VENDOR}/retrieve`, { status: filter.status, category: filter.category }),
  createVendor: (body: VendorInput) => api.post<Vendor>(`${VENDOR}/initiate`, body),
  controlVendor: (id: string, action: 'deactivate' | 'activate') => api.put(`${VENDOR}/${id}/control/${action}`),
  vendorAuditLog: (id: string) => api.get<AuditEntry[]>(`${VENDOR}/${id}/audit-log/retrieve`),
  agreements: (filter: { vendorId?: string; kind?: AgreementKind; standing?: AgreementStanding; status?: AgreementStatus }) =>
    api.get<Agreement[]>(`${VENDOR}/agreement/retrieve`, { vendorId: filter.vendorId, kind: filter.kind, standing: filter.standing, status: filter.status }),
  agreement: (id: string) => api.get<Agreement>(`${VENDOR}/agreement/${id}/retrieve`),
  createAgreement: (body: AgreementInput) => api.post<Agreement>(`${VENDOR}/agreement/initiate`, body),
  updateAgreement: (id: string, body: AgreementUpdate) => api.put(`${VENDOR}/agreement/${id}/update`, body),
  controlAgreement: (id: string, action: 'pause' | 'resume') => api.put(`${VENDOR}/agreement/${id}/control/${action}`),
  agreementAuditLog: (id: string) => api.get<AuditEntry[]>(`${VENDOR}/agreement/${id}/audit-log/retrieve`),
});

const INSTALL_KIT = '/it-install-kit/v1';

export const installKitApi = (api: ApiClient) => ({
  kits: (filter: { status?: InstallKitStatus; family?: InstallKitFamily } = {}) => api.get<InstallKit[]>(`${INSTALL_KIT}/retrieve`, { status: filter.status, family: filter.family }),
  reports: (filter: { kitId?: string; outcome?: InstallOutcome }, part?: Part) => api.getPage<InstallReport>(`${INSTALL_KIT}/install-report/retrieve`, { kitId: filter.kitId, outcome: filter.outcome }, part),
  stickDefinition: () => api.get<StickDefinition>(`${INSTALL_KIT}/stick-definition/retrieve`),
});

const LICENSE = '/it-license-registry/v1';

export const licenseApi = (api: ApiClient) => ({
  list: (filter: { status?: PolicyStatus; unit?: LicenseUnit; level?: LicenseLevel; vendorId?: string }) =>
    api.get<License[]>(`${LICENSE}/retrieve`, { status: filter.status, unit: filter.unit, level: filter.level, vendorId: filter.vendorId }),
  retrieve: (id: string) => api.get<License>(`${LICENSE}/${id}/retrieve`),
  create: (body: LicenseInput) => api.post<License>(`${LICENSE}/initiate`, body),
  control: (id: string, action: 'pause' | 'resume') => api.put(`${LICENSE}/${id}/control/${action}`),
  reports: (filter: { licenseId?: string }, limit = 20) => api.getFirst<UsageReport>(`${LICENSE}/usage/retrieve`, { licenseId: filter.licenseId }, limit),
  auditLog: (id: string) => api.get<AuditEntry[]>(`${LICENSE}/${id}/audit-log/retrieve`),
});

const IPAM = '/it-ipam/v1';

export const ipamApi = (api: ApiClient) => ({
  subnets: (filter: { status?: SubnetStatus; level?: SubnetLevel }) => api.get<Subnet[]>(`${IPAM}/retrieve`, { status: filter.status, level: filter.level }),
  subnet: (id: string) => api.get<Subnet>(`${IPAM}/${id}/retrieve`),
  createSubnet: (body: SubnetInput) => api.post<Subnet>(`${IPAM}/initiate`, body),
  controlSubnet: (id: string, action: 'retire' | 'reactivate') => api.put(`${IPAM}/${id}/control/${action}`),
  subnetAuditLog: (id: string) => api.get<AuditEntry[]>(`${IPAM}/${id}/audit-log/retrieve`),
  allocations: (filter: { subnetId?: string; status?: AllocationStatus }, limit = 200) =>
    api.getFirst<IpAllocation>(`${IPAM}/allocation/retrieve`, { subnetId: filter.subnetId, status: filter.status }, limit),
  allocate: (body: AllocationInput) => api.post<IpAllocation>(`${IPAM}/allocation/initiate`, body),
  release: (id: string) => api.put(`${IPAM}/allocation/${id}/control/release`),
});

const CLOUD_COST = '/it-cloud-cost/v1';

export const cloudCostApi = (api: ApiClient) => ({
  list: (filter: { status?: PolicyStatus; provider?: CloudProvider; currency?: CostCurrency; level?: CostLevel }) =>
    api.get<CloudAccount[]>(`${CLOUD_COST}/retrieve`, { status: filter.status, provider: filter.provider, currency: filter.currency, level: filter.level }),
  retrieve: (id: string) => api.get<CloudAccount>(`${CLOUD_COST}/${id}/retrieve`),
  create: (body: CloudAccountInput) => api.post<CloudAccount>(`${CLOUD_COST}/initiate`, body),
  control: (id: string, action: 'pause' | 'resume') => api.put(`${CLOUD_COST}/${id}/control/${action}`),
  reports: (filter: { accountId?: string }, limit = 31) => api.getFirst<CostReport>(`${CLOUD_COST}/cost/retrieve`, { accountId: filter.accountId }, limit),
  auditLog: (id: string) => api.get<AuditEntry[]>(`${CLOUD_COST}/${id}/audit-log/retrieve`),
});

const CLOUD_INVENTORY = '/it-cloud-inventory/v1';

export const cloudInventoryApi = (api: ApiClient) => ({
  list: (filter: { provider?: ResourceProvider; kind?: ResourceKind; state?: ResourceState; presence?: ResourcePresence }, limit = 100) =>
    api.getFirst<CloudResource>(`${CLOUD_INVENTORY}/retrieve`, { provider: filter.provider, kind: filter.kind, state: filter.state, presence: filter.presence }, limit),
  retrieve: (id: string) => api.get<CloudResource>(`${CLOUD_INVENTORY}/${id}/retrieve`),
  summary: () => api.get<ResourceSummary>(`${CLOUD_INVENTORY}/summary/retrieve`),
});

const DR = '/it-dr-registry/v1';

export const drApi = (api: ApiClient) => ({
  list: (filter: { status?: PolicyStatus; readiness?: Readiness }) => api.get<RecoveryPlan[]>(`${DR}/retrieve`, { status: filter.status, readiness: filter.readiness }),
  retrieve: (id: string) => api.get<RecoveryPlan>(`${DR}/${id}/retrieve`),
  create: (body: RecoveryPlanInput) => api.post<RecoveryPlan>(`${DR}/initiate`, body),
  control: (id: string, action: 'pause' | 'resume') => api.put(`${DR}/${id}/control/${action}`),
  exercises: (filter: { planId?: string; kind?: ExerciseKind; outcome?: ExerciseOutcome }, limit = 20) =>
    api.getFirst<RecoveryExercise>(`${DR}/exercise/retrieve`, { planId: filter.planId, kind: filter.kind, outcome: filter.outcome }, limit),
  report: (body: RecoveryExerciseInput) => api.post<RecoveryExercise>(`${DR}/exercise/initiate`, body),
  auditLog: (id: string) => api.get<AuditEntry[]>(`${DR}/${id}/audit-log/retrieve`),
});

const PROCUREMENT = '/it-procurement/v1';

export const procurementApi = (api: ApiClient) => ({
  list: (filter: { status?: OrderStatus; currency?: CostCurrency; fulfilment?: OrderFulfilment; late?: boolean }, limit = 100) =>
    api.getFirst<PurchaseOrder>(`${PROCUREMENT}/retrieve`, { status: filter.status, currency: filter.currency, fulfilment: filter.fulfilment, late: filter.late ? 'true' : undefined }, limit),
  summary: () => api.get<OrderSummary>(`${PROCUREMENT}/summary/retrieve`),
  retrieve: (id: string) => api.get<PurchaseOrder>(`${PROCUREMENT}/${id}/retrieve`),
  create: (body: PurchaseOrderInput) => api.post<PurchaseOrder>(`${PROCUREMENT}/initiate`, body),
  submit: (id: string) => api.put(`${PROCUREMENT}/${id}/control/submit`),
  decide: (id: string, approverId: string, outcome: 'APPROVE' | 'REJECT') => api.put<PurchaseOrder>(`${PROCUREMENT}/${id}/approval/capture`, { approverId, outcome }),
  place: (id: string) => api.put(`${PROCUREMENT}/${id}/control/place`),
  cancel: (id: string) => api.put(`${PROCUREMENT}/${id}/control/cancel`),
  receive: (id: string, body: { lineNo: number; deliveryRef: string; quantity: number }) => api.post<OrderReceipt>(`${PROCUREMENT}/${id}/receipt/initiate`, body),
  receipts: (id: string) => api.get<OrderReceipt[]>(`${PROCUREMENT}/${id}/receipt/retrieve`),
  auditLog: (id: string) => api.get<AuditEntry[]>(`${PROCUREMENT}/${id}/audit-log/retrieve`),
  bands: () => api.get<ApprovalBand[]>(`${PROCUREMENT}/band/retrieve`),
  createBand: (body: ApprovalBandInput) => api.post<ApprovalBand>(`${PROCUREMENT}/band/initiate`, body),
  retireBand: (id: string) => api.put(`${PROCUREMENT}/band/${id}/control/retire`),
});

/** A registry that answers the promises contract (platform ADR-001), and the page that shows its items. */
export interface PromiseRegistry {
  domain: string;
  name: MessageKey;
  page: string;
}

/** In the order the screen shows them: what protects the estate, then whether it holds, then what was agreed and bought. */
export const PROMISE_REGISTRIES: readonly PromiseRegistry[] = [
  { domain: 'it-backup-registry', name: 'nav.backups', page: '/backups' },
  { domain: 'it-dr-registry', name: 'nav.recovery', page: '/recovery' },
  { domain: 'it-patch-registry', name: 'nav.patches', page: '/patches' },
  { domain: 'it-capacity-registry', name: 'nav.capacity', page: '/capacity' },
  { domain: 'it-cloud-inventory', name: 'nav.cloudInventory', page: '/cloud-inventory' },
  { domain: 'it-vendor-registry', name: 'nav.vendors', page: '/vendors' },
  { domain: 'it-license-registry', name: 'nav.licenses', page: '/licenses' },
  { domain: 'it-procurement', name: 'nav.procurement', page: '/procurement' },
];

const MOST_PROMISES = 500;

export const promisesApi = (api: ApiClient) => ({
  /**
   * The broken promises of a registry, the ones that changed longest ago first. The route returns every broken one, up to the limit, and also those that changed
   * lately, kept or not: the shortest window is asked for because only the broken ones are shown.
   */
  broken: async (registry: PromiseRegistry): Promise<{ broken: RegistryPromise[]; capped: boolean }> => {
    const promises = await api.get<RegistryPromise[]>(`/${registry.domain}/v1/promises/retrieve`, { changedWithinDays: '1', limit: String(MOST_PROMISES) });
    const broken = promises.filter((promise) => promise.verdict === 'BROKEN').sort((a, b) => Date.parse(a.changedAt) - Date.parse(b.changedAt));
    return { broken, capped: broken.length >= MOST_PROMISES };
  },
});
