// Mirrors the gateway's response DTOs (records of the Micronaut services). Fields the API omits when null are optional.

export const ASSET_CATEGORIES = [
  'LAPTOP', 'DESKTOP', 'SERVER', 'NETWORK_DEVICE', 'STORAGE_ARRAY', 'PERIPHERAL', 'MOBILE_DEVICE', 'IOT_SENSOR', 'VIRTUAL_MACHINE', 'SOFTWARE_LICENSE',
] as const;
export type AssetCategory = (typeof ASSET_CATEGORIES)[number];

export type AssetStatus = 'PROVISIONED' | 'READY' | 'DEPLOYED' | 'MAINTENANCE' | 'DECOMMISSIONED';
export const ASSET_STATUSES: AssetStatus[] = ['PROVISIONED', 'READY', 'DEPLOYED', 'MAINTENANCE', 'DECOMMISSIONED'];

export interface Asset {
  id: string;
  organisationId: string;
  name: string;
  category: AssetCategory;
  serialNumber: string;
  specifications?: Record<string, string>;
  status: AssetStatus;
  assignedToUserId?: string;
  locationId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditEntry {
  occurredAt: string;
  action: string;
  executor: string;
  fromStatus?: string;
  toStatus?: string;
  detail?: string;
}

export type DiscoveredItemStatus = 'DISCOVERED' | 'UNDER_REVIEW' | 'PROMOTING' | 'PROMOTED' | 'IGNORED';
export const DISCOVERED_ITEM_STATUSES: DiscoveredItemStatus[] = ['DISCOVERED', 'UNDER_REVIEW', 'PROMOTING', 'PROMOTED', 'IGNORED'];

export interface DiscoveredItem {
  id: string;
  organisationId: string;
  source: string;
  externalKey: string;
  name: string;
  suggestedCategory?: AssetCategory;
  rawAttributes?: Record<string, string>;
  matchedAssetId?: string;
  promotedAssetId?: string;
  status: DiscoveredItemStatus;
  firstSeenAt: string;
  lastSeenAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface TopologyNode {
  id: string;
  organisationId: string;
  nodeType: string;
  externalId: string;
  label: string;
  attributes?: Record<string, string>;
  status: 'ACTIVE' | 'RETIRED';
  createdAt: string;
  updatedAt: string;
}

export interface TopologyEdge {
  id: string;
  organisationId: string;
  relationshipType: string;
  sourceNodeId: string;
  targetNodeId: string;
  status: 'ACTIVE' | 'RETIRED';
  createdAt: string;
  updatedAt: string;
}

export type TraversalDirection = 'DOWNSTREAM' | 'UPSTREAM' | 'BOTH';

export interface ImpactedNode {
  nodeId: string;
  nodeType: string;
  externalId: string;
  label: string;
  hops: number;
  direction: TraversalDirection;
}

export interface BlastRadius {
  nodeId: string;
  maxHops: number;
  direction: TraversalDirection;
  impactedNodes: ImpactedNode[];
}

export interface LedgerEntry {
  id: string;
  organisationId: string;
  sequence: number;
  occurredAt: string;
  recordedAt: string;
  source: string;
  actor: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  detail?: string;
  recordedBy: string;
  previousHash: string;
  hash: string;
}

export interface ChainIntegrity {
  valid: boolean;
  entriesChecked: number;
  headSequence: number;
  headHash?: string;
  firstBrokenSequence?: number;
  reason?: string;
  /** How many anchors published outside the database the chain was confirmed against. */
  anchorsVerified: number;
}

export type SubscriptionStatus = 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED';
export type PlanStatus = 'DRAFT' | 'ACTIVE' | 'RETIRED';

export interface Subscription {
  id: string;
  organisationId: string;
  planCode: string;
  status: SubscriptionStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Plan {
  id: string;
  code: string;
  name: string;
  /** feature -> limit: -1 unlimited, 0 not included, a positive number is the allowed quantity. */
  entitlements: Record<string, number>;
  status: PlanStatus;
  createdAt: string;
  updatedAt: string;
}

/** Where an entitlement answer came from: the organisation's own plan, the default plan, a suspension, or nothing configured (allowed). */
export type EntitlementSource = 'SUBSCRIPTION' | 'DEFAULT_PLAN' | 'SUSPENDED' | 'UNMANAGED';

export interface Entitlement {
  feature: string;
  allowed: boolean;
  /** The allowed quantity; absent when unlimited or not allowed. */
  limit?: number;
  source: EntitlementSource;
  planCode?: string;
}

export type StockStatus = 'ACTIVE' | 'DISCONTINUED';
export const STOCK_STATUSES: StockStatus[] = ['ACTIVE', 'DISCONTINUED'];

export interface StockItem {
  id: string;
  organisationId: string;
  sku: string;
  name: string;
  unit: string;
  onHand: number;
  reorderLevel: number;
  /** True when the quantity on hand is at or under the reorder level. */
  belowReorderLevel: boolean;
  status: StockStatus;
  createdAt: string;
  updatedAt: string;
}

export interface StockEntry {
  occurredAt: string;
  action: string;
  executor: string;
  /** The signed change to the quantity on hand (0 for entries that do not move stock). */
  quantity: number;
  balanceAfter: number;
  reason?: string;
}

// ---- Approvals (workflow-approval-service, ADR-033/034) ----

export interface ApprovalStage {
  requiredApprovals: number;
  eligibleApproverIds: string[];
}

export interface ApprovalPolicy {
  id: string;
  organisationId: string;
  name: string;
  /** The first stage (the whole quorum of a one-stage policy). */
  requiredApprovals: number;
  eligibleApproverIds: string[];
  stages: ApprovalStage[];
  createdAt: string;
  updatedAt: string;
}

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export const APPROVAL_STATUSES: ApprovalStatus[] = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'];

export interface ApprovalDecision {
  approverId: string;
  outcome: 'APPROVE' | 'REJECT';
  comment?: string;
  decidedAt: string;
  /** One-based. */
  stage: number;
}

export interface ApprovalRequest {
  id: string;
  organisationId: string;
  subjectType: string;
  subjectId: string;
  requesterId: string;
  policyId: string;
  /** The stage the request is waiting on now. */
  requiredApprovals: number;
  eligibleApproverIds: string[];
  /** One-based. */
  currentStage: number;
  stages: ApprovalStage[];
  status: ApprovalStatus;
  decisions: ApprovalDecision[];
  createdAt: string;
  updatedAt: string;
}

// ---- Incidents (it-incident-management-service, ADR-030..033) ----

export type IncidentImpact = 'LOW' | 'MEDIUM' | 'HIGH';
export const INCIDENT_LEVELS: IncidentImpact[] = ['LOW', 'MEDIUM', 'HIGH'];
export type IncidentPriority = 'P1' | 'P2' | 'P3' | 'P4';
export const INCIDENT_PRIORITIES: IncidentPriority[] = ['P1', 'P2', 'P3', 'P4'];
export type IncidentStatus = 'NEW' | 'ACKNOWLEDGED' | 'IN_PROGRESS' | 'ON_HOLD' | 'RESOLVED' | 'CLOSED' | 'CANCELLED';
export const INCIDENT_STATUSES: IncidentStatus[] = ['NEW', 'ACKNOWLEDGED', 'IN_PROGRESS', 'ON_HOLD', 'RESOLVED', 'CLOSED', 'CANCELLED'];

/** One SLA target: still running, met, or breached - worked out by the service when it is read. */
export interface IncidentSla {
  dueAt: string;
  state: 'PENDING' | 'MET' | 'BREACHED';
}

export interface IncidentComment {
  commentId: string;
  author: string;
  text: string;
  internal: boolean;
  createdAt: string;
}

export interface Incident {
  id: string;
  organisationId: string;
  requesterId: string;
  title: string;
  description: string;
  impact: IncidentImpact;
  urgency: IncidentImpact;
  priority: IncidentPriority;
  status: IncidentStatus;
  assigneeId?: string;
  affectedAssetIds: string[];
  relatedChangeIds: string[];
  holdReason?: string;
  resolutionCode?: string;
  resolutionNotes?: string;
  reopenCount: number;
  /** Absent for a cancelled incident, which has no SLA to meet. */
  response?: IncidentSla;
  resolution?: IncidentSla;
  acknowledgedAt?: string;
  resolvedAt?: string;
  comments: IncidentComment[];
  createdAt: string;
  updatedAt: string;
}

// ---- Service catalog and requests (it-service-request-service, ADR-030..034) ----

export type CatalogItemStatus = 'DRAFT' | 'PUBLISHED' | 'RETIRED';
export const CATALOG_STATUSES: CatalogItemStatus[] = ['DRAFT', 'PUBLISHED', 'RETIRED'];

/** One question a requester answers when ordering the item. */
export interface CatalogField {
  key: string;
  label: string;
  required: boolean;
}

export interface CatalogItem {
  id: string;
  organisationId: string;
  code: string;
  name: string;
  description?: string;
  category?: string;
  fields: CatalogField[];
  fulfilmentTargetHours: number;
  /** Present when the item needs approval first (a policy on workflow-approval, possibly a chain). */
  approvalPolicyId?: string;
  status: CatalogItemStatus;
  createdAt: string;
  updatedAt: string;
}

export type RequestStatus = 'SUBMITTED' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'RETURNED' | 'IN_FULFILMENT' | 'FULFILLED' | 'CLOSED' | 'CANCELLED';
export const REQUEST_STATUSES: RequestStatus[] = ['SUBMITTED', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'RETURNED', 'IN_FULFILMENT', 'FULFILLED', 'CLOSED', 'CANCELLED'];

/** The fulfilment target: still running, met, or breached - worked out by the service when it is read. */
export interface RequestSla {
  dueAt: string;
  state: 'PENDING' | 'MET' | 'BREACHED';
}

export type RequestComment = IncidentComment;

export interface ServiceRequest {
  id: string;
  organisationId: string;
  requesterId: string;
  catalogItemId: string;
  catalogItemCode: string;
  catalogItemName: string;
  answers: Record<string, string>;
  status: RequestStatus;
  assigneeId?: string;
  approvalRequestId?: string;
  /** Absent for a cancelled or rejected request, which owes no SLA. */
  fulfilment?: RequestSla;
  startedAt?: string;
  fulfilledAt?: string;
  /** What an approver asked to fix, while the request is RETURNED. */
  returnReason?: string;
  fulfilmentNotes?: string;
  comments: RequestComment[];
  createdAt: string;
  updatedAt: string;
}

// ---- Problems (it-problem-management-service, ADR-030..033) ----

export type ProblemPriority = 'P1' | 'P2' | 'P3' | 'P4';
export const PROBLEM_PRIORITIES: ProblemPriority[] = ['P1', 'P2', 'P3', 'P4'];
export type ProblemStatus = 'NEW' | 'UNDER_INVESTIGATION' | 'KNOWN_ERROR' | 'RESOLVED' | 'CLOSED' | 'CANCELLED';
export const PROBLEM_STATUSES: ProblemStatus[] = ['NEW', 'UNDER_INVESTIGATION', 'KNOWN_ERROR', 'RESOLVED', 'CLOSED', 'CANCELLED'];

export interface ProblemComment {
  commentId: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface Problem {
  id: string;
  organisationId: string;
  title: string;
  description: string;
  priority: ProblemPriority;
  status: ProblemStatus;
  assigneeId?: string;
  relatedIncidentIds: string[];
  relatedChangeIds: string[];
  affectedAssetIds: string[];
  rootCause?: string;
  workaround?: string;
  resolution?: string;
  reopenCount: number;
  comments: ProblemComment[];
  createdAt: string;
  updatedAt: string;
}

// ---- Knowledge base (it-knowledge-base-service, ADR-030..033) ----

export type ArticleStatus = 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' | 'RETIRED';
export const ARTICLE_STATUSES: ArticleStatus[] = ['DRAFT', 'IN_REVIEW', 'PUBLISHED', 'RETIRED'];
export type ArticleVisibility = 'INTERNAL' | 'PUBLIC';
export const ARTICLE_VISIBILITIES: ArticleVisibility[] = ['INTERNAL', 'PUBLIC'];

/** An article as read. For a REQUESTER the people, the review comment and the links are absent. */
export interface Article {
  id: string;
  organisationId: string;
  /** Shared by every version of the same article. */
  articleKey: string;
  version: number;
  title: string;
  body: string;
  category?: string;
  keywords: string[];
  visibility: ArticleVisibility;
  status: ArticleStatus;
  authorId?: string;
  reviewerId?: string;
  /** What the reviewer asked to change, while the article is back in DRAFT. */
  reviewComment?: string;
  publishedAt?: string;
  relatedProblemIds?: string[];
  relatedIncidentIds?: string[];
  createdAt: string;
  updatedAt: string;
}

// ---- External ticketing (it-external-ticketing-service, ADR-030..033) ----

export type ConnectionProvider = 'JIRA' | 'SERVICENOW';
export const CONNECTION_PROVIDERS: ConnectionProvider[] = ['JIRA', 'SERVICENOW'];
export type ConnectionStatus = 'ACTIVE' | 'DISABLED';

/** A registered ServiceNow or Jira instance. It names the environment variables that hold its secrets and never carries a secret. */
export interface Connection {
  id: string;
  organisationId: string;
  name: string;
  provider: ConnectionProvider;
  baseUrl: string;
  secretRef: string;
  secretConfigured: boolean;
  webhookSecretRef: string;
  webhookSecretConfigured: boolean;
  integrationActor: string;
  projectKey?: string;
  outboundStatus: Record<string, string>;
  inboundActions: Record<string, string>;
  status: ConnectionStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ConnectionCheck {
  secretConfigured: boolean;
  webhookSecretConfigured: boolean;
  reachable: boolean;
  problem?: string;
}

export type LinkStatus = 'PENDING' | 'LINKED' | 'FAILED' | 'DETACHED';
export const LINK_STATUSES: LinkStatus[] = ['PENDING', 'LINKED', 'FAILED', 'DETACHED'];
export type LinkSubjectType = 'INCIDENT' | 'SERVICE_REQUEST' | 'PROBLEM';
export const LINK_SUBJECT_TYPES: LinkSubjectType[] = ['INCIDENT', 'SERVICE_REQUEST', 'PROBLEM'];

/** The pairing of a platform item with a ticket at a provider. Only ids, statuses and times: never the ticket text. */
export interface TicketLink {
  id: string;
  organisationId: string;
  connectionId: string;
  subjectType: LinkSubjectType;
  subjectId: string;
  externalId?: string;
  externalUrl?: string;
  status: LinkStatus;
  lastPushedStatus?: string;
  syncedComments: number;
  lastSyncedAt?: string;
  lastDirection?: 'OUTBOUND' | 'INBOUND';
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

// ---- Health monitoring (it-health-monitoring-service, ADR-030..033) ----

export type CheckType = 'HTTP' | 'TCP';
export const CHECK_TYPES: CheckType[] = ['HTTP', 'TCP'];
export type CheckStatus = 'ACTIVE' | 'PAUSED';
export const CHECK_STATUSES: CheckStatus[] = ['ACTIVE', 'PAUSED'];
export type Health = 'UNKNOWN' | 'UP' | 'DOWN';
export const HEALTHS: Health[] = ['UNKNOWN', 'UP', 'DOWN'];

export interface HealthCheck {
  id: string;
  organisationId: string;
  name: string;
  type: CheckType;
  target: string;
  assetId?: string;
  intervalSeconds: number;
  timeoutMillis: number;
  expectedStatus?: number;
  failureThreshold: number;
  successThreshold: number;
  status: CheckStatus;
  health: Health;
  consecutiveFailures: number;
  lastCheckedAt?: string;
  lastLatencyMillis?: number;
  /** One of a fixed vocabulary (timeout, connection refused, dns failure, unexpected status, address not allowed, probe failed): never text from the target. */
  lastError?: string;
  lastStateChangeAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProbeResult {
  at: string;
  ok: boolean;
  statusCode?: number;
  latencyMillis: number;
  error?: string;
}

export interface HealthSummary {
  total: number;
  up: number;
  down: number;
  unknown: number;
  paused: number;
}

export type Severity = 'LOW' | 'MEDIUM' | 'HIGH';
export const SEVERITIES: Severity[] = ['LOW', 'MEDIUM', 'HIGH'];
export type RuleStatus = 'ACTIVE' | 'PAUSED';
export type AlertStatus = 'OPEN' | 'RESOLVED';
export const ALERT_STATUSES: AlertStatus[] = ['OPEN', 'RESOLVED'];

/** What a rule watches: the health checks, or the promises the registries judge (a broken backup, patch or capacity policy). */
export type RuleSource = 'HEALTH_CHECK' | 'BACKUP' | 'PATCH' | 'CAPACITY' | 'VENDOR' | 'LICENSE' | 'DR' | 'CLOUD_INVENTORY' | 'PROCUREMENT';
export const RULE_SOURCES: { value: RuleSource; label: string; noun: string }[] = [
  { value: 'HEALTH_CHECK', label: 'Health checks', noun: 'check' },
  { value: 'BACKUP', label: 'Backup policies', noun: 'backup policy' },
  { value: 'PATCH', label: 'Patch policies', noun: 'patch policy' },
  { value: 'CAPACITY', label: 'Capacity policies', noun: 'capacity policy' },
  { value: 'VENDOR', label: 'Vendor agreements', noun: 'vendor agreement' },
  { value: 'LICENSE', label: 'Software licences', noun: 'software licence' },
  { value: 'DR', label: 'Recovery plans', noun: 'recovery plan' },
  { value: 'CLOUD_INVENTORY', label: 'Cloud resources', noun: 'cloud resource' },
  { value: 'PROCUREMENT', label: 'Purchase orders', noun: 'purchase order' },
];

/** What kind of trouble an alert is, from a fixed list (alerting ADR-040). A rule that names none takes the class of its source. */
export type AlertClass = 'AVAILABILITY' | 'CAPACITY' | 'PROTECTION' | 'CONTRACT';
export const ALERT_CLASSES: { value: AlertClass; label: string }[] = [
  { value: 'AVAILABILITY', label: 'Availability' },
  { value: 'CAPACITY', label: 'Capacity' },
  { value: 'PROTECTION', label: 'Protection' },
  { value: 'CONTRACT', label: 'Contract' },
];
/** The class an alert of each source has when its rule names none. */
export const DEFAULT_CLASS: Record<RuleSource, AlertClass> = {
  HEALTH_CHECK: 'AVAILABILITY', BACKUP: 'PROTECTION', PATCH: 'PROTECTION', CAPACITY: 'CAPACITY', VENDOR: 'CONTRACT', LICENSE: 'CONTRACT', DR: 'PROTECTION', CLOUD_INVENTORY: 'AVAILABILITY', PROCUREMENT: 'CONTRACT',
};

/** The part of the estate an alert is about, from a fixed list. Optional: unsaid is a valid answer. */
export type AlertComponent = 'NETWORK' | 'COMPUTE' | 'STORAGE' | 'DATABASE' | 'APPLICATION' | 'SECURITY' | 'CLOUD' | 'OTHER';
export const ALERT_COMPONENTS: { value: AlertComponent; label: string }[] = [
  { value: 'NETWORK', label: 'Network' },
  { value: 'COMPUTE', label: 'Compute' },
  { value: 'STORAGE', label: 'Storage' },
  { value: 'DATABASE', label: 'Database' },
  { value: 'APPLICATION', label: 'Application' },
  { value: 'SECURITY', label: 'Security' },
  { value: 'CLOUD', label: 'Cloud' },
  { value: 'OTHER', label: 'Other' },
];
export const classLabel = (value?: AlertClass) => ALERT_CLASSES.find((c) => c.value === value)?.label ?? value;
export const componentLabel = (value?: AlertComponent) => ALERT_COMPONENTS.find((c) => c.value === value)?.label ?? value;

export interface AlertRule {
  id: string;
  organisationId: string;
  name: string;
  /** Left out (older rules): the health checks. */
  source?: RuleSource;
  /** Left out: the rule covers every check (or policy of its source) of the tenant. */
  checkId?: string;
  impact: Severity;
  urgency: Severity;
  requesterId: string;
  status: RuleStatus;
  /** The NAME of an environment variable that holds a webhook address (never the address itself). */
  notifyTarget?: string;
  escalateTarget?: string;
  /** Minutes an incident may stay unacknowledged before the escalation target is told. */
  escalateAfterMinutes?: number;
  /** Minutes after a resolution in which the check going down again reopens that alert (0 = never). */
  reopenWithinMinutes: number;
  /** The class that applies: the one the rule names, else the one of its source. Left out by a service older than ADR-040. */
  alertClass?: AlertClass;
  /** Left out: the rule says nothing about the part of the estate. */
  component?: AlertComponent;
  createdAt: string;
  updatedAt: string;
}

export interface AlertRuleInput {
  name: string;
  /** Left out: the health checks. */
  source?: RuleSource;
  checkId?: string;
  impact: Severity;
  urgency: Severity;
  requesterId: string;
  notifyTarget?: string;
  escalateTarget?: string;
  escalateAfterMinutes?: number;
  reopenWithinMinutes?: number;
  /** Left out: the class of the source. */
  alertClass?: AlertClass;
  component?: AlertComponent;
}

/** What came of one notice to a webhook ({@code OPENED_0}, {@code REOPENED_1}, {@code ESCALATED_0}...: the event and the cycle of the outage). */
export interface AlertNotice {
  notice: string;
  attempts: number;
  lastAttemptAt?: string;
  sentAt?: string;
  /** A fixed reason, never what the webhook answered. */
  lastError?: string;
}

/** One outage of one check. Opened and resolved by the evaluation, never by hand. */
export interface Alert {
  id: string;
  organisationId: string;
  ruleId: string;
  checkId: string;
  checkName: string;
  assetId?: string;
  status: AlertStatus;
  openedAt: string;
  resolvedAt?: string;
  incidentId?: string;
  lastError?: string;
  /** Why the incident is not there yet (a short fixed line); the next round retries. */
  problem?: string;
  updatedAt: string;
  /** How many times the same check going down again reopened this alert. */
  reopenCount: number;
  reopenedAt?: string;
  notices: AlertNotice[];
  /** What its rule said when it opened; left out for an alert opened before classification existed. */
  alertClass?: AlertClass;
  component?: AlertComponent;
}

export interface Evaluation {
  opened: number;
  resolved: number;
  incidentsOpened: number;
  reopened: number;
  notified: number;
}

export type WindowStatus = 'ACTIVE' | 'CANCELLED';

/** A planned silence: no alert is opened or reopened and no notice is sent for the check (or every check) meanwhile. */
export interface MaintenanceWindow {
  id: string;
  organisationId: string;
  name: string;
  /** Left out: the window covers every check of the tenant. */
  checkId?: string;
  startsAt: string;
  endsAt: string;
  status: WindowStatus;
  createdAt: string;
  updatedAt: string;
}

export interface MaintenanceWindowInput {
  name: string;
  checkId?: string;
  startsAt: string;
  endsAt: string;
}

// ---- Backup registry (it-backup-registry-service, ADR-030..033) ----

export type PolicyStatus = 'ACTIVE' | 'PAUSED';
export const POLICY_STATUSES: PolicyStatus[] = ['ACTIVE', 'PAUSED'];
export type Protection = 'PAUSED' | 'NEVER' | 'OK' | 'RPO_BREACHED';
export const PROTECTIONS: Protection[] = ['OK', 'NEVER', 'RPO_BREACHED', 'PAUSED'];
export type RestoreTest = 'NOT_REQUIRED' | 'OK' | 'OVERDUE';
export type RunKind = 'BACKUP' | 'RESTORE_TEST';
export const RUN_KINDS: RunKind[] = ['BACKUP', 'RESTORE_TEST'];
export type RunOutcome = 'SUCCEEDED' | 'FAILED';
export const RUN_OUTCOMES: RunOutcome[] = ['SUCCEEDED', 'FAILED'];

/** A promise about one asset, judged when read: `protection`, `restoreTest` and `rtoMet` are never stored. */
export interface BackupPolicy {
  id: string;
  organisationId: string;
  name: string;
  assetId: string;
  frequencyHours: number;
  rpoHours: number;
  rtoMinutes: number;
  retentionDays: number;
  restoreTestEveryDays?: number;
  status: PolicyStatus;
  protection: Protection;
  protectedUntil?: string;
  restoreTest: RestoreTest;
  restoreTestDueAt?: string;
  /** Unknown (left out) until a restore was tested. */
  rtoMet?: boolean;
  lastRunAt?: string;
  lastSuccessAt?: string;
  lastRestoreTestAt?: string;
  lastRestoreMinutes?: number;
  createdAt: string;
  updatedAt: string;
}

export interface BackupPolicyInput {
  name: string;
  assetId: string;
  frequencyHours: number;
  rpoHours: number;
  rtoMinutes: number;
  retentionDays: number;
  restoreTestEveryDays?: number;
}

export interface BackupRun {
  id: string;
  policyId: string;
  kind: RunKind;
  outcome: RunOutcome;
  startedAt: string;
  finishedAt: string;
  durationMinutes: number;
  sizeBytes?: number;
  /** One of a fixed vocabulary (TIMEOUT, STORAGE_FULL, SOURCE_UNREACHABLE, AUTH_FAILED, CHECKSUM_MISMATCH, OTHER): never the tool's own words. */
  failureReason?: string;
  reportedBy: string;
  reportedAt: string;
}

// ---- Patch registry (it-patch-registry-service, ADR-030..033) ----

export type PatchSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export const PATCH_SEVERITIES: PatchSeverity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
export type PatchCompliance = 'COMPLIANT' | 'OVERDUE' | 'PAUSED';
export const PATCH_COMPLIANCES: PatchCompliance[] = ['COMPLIANT', 'OVERDUE', 'PAUSED'];
export type FindingStatus = 'PENDING' | 'APPLIED' | 'WAIVED';
export const FINDING_STATUSES: FindingStatus[] = ['PENDING', 'WAIVED', 'APPLIED'];
export type WaiverReason = 'NOT_APPLICABLE' | 'COMPENSATING_CONTROL' | 'ACCEPTED_RISK' | 'VENDOR_NO_FIX';
export const WAIVER_REASONS: WaiverReason[] = ['NOT_APPLICABLE', 'COMPENSATING_CONTROL', 'ACCEPTED_RISK', 'VENDOR_NO_FIX'];

/** The promise about one asset, judged when read: `compliance` and the counts are never stored. */
export interface PatchPolicy {
  id: string;
  organisationId: string;
  name: string;
  assetId: string;
  criticalDays: number;
  highDays: number;
  mediumDays: number;
  lowDays: number;
  status: PolicyStatus;
  compliance: PatchCompliance;
  openFindings: number;
  overdueFindings: number;
  waivedFindings: number;
  oldestOverdueDueAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PatchPolicyInput {
  name: string;
  assetId: string;
  criticalDays: number;
  highDays: number;
  mediumDays: number;
  lowDays: number;
}

/** A patch available for the asset a policy covers; the deadline and `overdue` are judged when read. */
export interface PatchFinding {
  id: string;
  policyId: string;
  patchRef: string;
  severity: PatchSeverity;
  announcedAt: string;
  status: FindingStatus;
  dueAt?: string;
  overdue: boolean;
  appliedAt?: string;
  waiverReason?: WaiverReason;
  waivedUntil?: string;
  reportedBy: string;
  reportedAt: string;
}

// ---- Capacity registry (it-capacity-registry-service, ADR-030..033) ----

export type CapacityMetric = 'DISK' | 'MEMORY' | 'CPU' | 'NETWORK' | 'LICENSES' | 'OTHER';
export const CAPACITY_METRICS: CapacityMetric[] = ['DISK', 'MEMORY', 'CPU', 'NETWORK', 'LICENSES', 'OTHER'];
export type CapacityLevel = 'PAUSED' | 'NO_DATA' | 'OK' | 'WARNING' | 'CRITICAL';
export const CAPACITY_LEVELS: CapacityLevel[] = ['CRITICAL', 'WARNING', 'OK', 'NO_DATA', 'PAUSED'];
export type CapacityForecast = 'NOT_ENOUGH_DATA' | 'STABLE' | 'WITHIN_HORIZON' | 'BEYOND_HORIZON';
export const CAPACITY_FORECASTS: CapacityForecast[] = ['WITHIN_HORIZON', 'BEYOND_HORIZON', 'STABLE', 'NOT_ENOUGH_DATA'];

/** The watch on one metric of one asset. `level`, `utilisationPercent`, `stale` and the forecast are judged when read, never stored; a paused policy has no forecast. */
export interface CapacityPolicy {
  id: string;
  organisationId: string;
  name: string;
  assetId: string;
  metric: CapacityMetric;
  limit: number;
  warnPercent: number;
  criticalPercent: number;
  windowDays: number;
  horizonDays: number;
  reportEveryHours: number;
  status: PolicyStatus;
  level: CapacityLevel;
  utilisationPercent?: number;
  stale: boolean;
  forecast?: CapacityForecast;
  daysToLimit?: number;
  projectedExhaustionAt?: string;
  lastValue?: number;
  lastMeasuredAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CapacityPolicyInput {
  name: string;
  assetId: string;
  metric: CapacityMetric;
  limit: number;
  warnPercent: number;
  criticalPercent: number;
  windowDays: number;
  horizonDays: number;
  reportEveryHours: number;
}

/** A measurement a tool reported: a value and a moment, nothing else. */
export interface CapacitySample {
  id: string;
  policyId: string;
  value: number;
  measuredAt: string;
  reportedBy: string;
  reportedAt: string;
}


// ---- Vendor registry (it-vendor-registry-service, ADR-030..033) ----

export type VendorCategory = 'HARDWARE' | 'SOFTWARE' | 'CLOUD' | 'SERVICES' | 'OTHER';
export const VENDOR_CATEGORIES: VendorCategory[] = ['HARDWARE', 'SOFTWARE', 'CLOUD', 'SERVICES', 'OTHER'];
export type VendorStatus = 'ACTIVE' | 'INACTIVE';
export const VENDOR_STATUSES: VendorStatus[] = ['ACTIVE', 'INACTIVE'];

/** A company the organisation buys from: a name and a category, nothing about a person and nothing about money. */
export interface Vendor {
  id: string;
  organisationId: string;
  name: string;
  category: VendorCategory;
  status: VendorStatus;
  createdAt: string;
  updatedAt: string;
}

export interface VendorInput {
  name: string;
  category: VendorCategory;
}

export type AgreementKind = 'CONTRACT' | 'WARRANTY' | 'SUPPORT' | 'LICENSE' | 'DR';
export const AGREEMENT_KINDS: AgreementKind[] = ['CONTRACT', 'WARRANTY', 'SUPPORT', 'LICENSE'];
/** Judged when read, never stored: the day it is read decides. */
export type AgreementStanding = 'PAUSED' | 'NOT_STARTED' | 'IN_FORCE' | 'EXPIRING' | 'EXPIRED';
export const AGREEMENT_STANDINGS: AgreementStanding[] = ['EXPIRING', 'EXPIRED', 'IN_FORCE', 'NOT_STARTED', 'PAUSED'];
export type AgreementStatus = 'ACTIVE' | 'PAUSED';

/** What a vendor owes: a contract, a warranty, a support plan or a licence term. The days are calendar days (YYYY-MM-DD). */
export interface Agreement {
  id: string;
  organisationId: string;
  vendorId: string;
  kind: AgreementKind;
  reference: string;
  assetId?: string;
  startsOn: string;
  endsOn: string;
  noticeDays: number;
  autoRenew: boolean;
  status: AgreementStatus;
  standing: AgreementStanding;
  /** Days from the day it was read to the last day; negative once it ended; left out when paused. */
  daysToEnd?: number;
  createdAt: string;
  updatedAt: string;
}

export interface AgreementInput {
  vendorId: string;
  kind: AgreementKind;
  reference: string;
  assetId?: string;
  startsOn: string;
  endsOn: string;
  noticeDays: number;
  autoRenew: boolean;
}

/** The whole definition again, minus the vendor and the reference, which identify the agreement. */
export interface AgreementUpdate {
  kind: AgreementKind;
  assetId?: string;
  startsOn: string;
  endsOn: string;
  noticeDays: number;
  autoRenew: boolean;
}

// ---- Licence registry (it-license-registry-service, ADR-030..033) ----

export type LicenseUnit = 'USER' | 'DEVICE' | 'INSTALL' | 'CORE' | 'OTHER';
export const LICENSE_UNITS: LicenseUnit[] = ['USER', 'DEVICE', 'INSTALL', 'CORE', 'OTHER'];
/** Judged when read, never stored. */
export type LicenseLevel = 'PAUSED' | 'NO_DATA' | 'OK' | 'NEAR_LIMIT' | 'OVER_LIMIT';
export const LICENSE_LEVELS: LicenseLevel[] = ['OVER_LIMIT', 'NEAR_LIMIT', 'OK', 'NO_DATA', 'PAUSED'];

/** Seats of a product bought by the organisation, with the latest count of seats in use an inventory tool reported. */
export interface License {
  id: string;
  organisationId: string;
  product: string;
  unit: LicenseUnit;
  entitled: number;
  warnPercent: number;
  reportEveryHours: number;
  vendorId?: string;
  agreementId?: string;
  status: PolicyStatus;
  level: LicenseLevel;
  usagePercent?: number;
  /** Seats bought minus seats in use: negative when over. */
  available?: number;
  stale: boolean;
  lastInUse?: number;
  lastMeasuredAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LicenseInput {
  product: string;
  unit: LicenseUnit;
  entitled: number;
  warnPercent: number;
  reportEveryHours: number;
  vendorId?: string;
  agreementId?: string;
}

/** A count of seats in use at a moment, never a list of people. */
export interface UsageReport {
  id: string;
  licenseId: string;
  inUse: number;
  measuredAt: string;
  reportedBy: string;
  reportedAt: string;
}

// ---- IP address management (it-ipam-service, ADR-030..033) ----

export type SubnetStatus = 'ACTIVE' | 'RETIRED';
export const SUBNET_STATUSES: SubnetStatus[] = ['ACTIVE', 'RETIRED'];
/** Judged when read from the addresses allocated, never stored. */
export type SubnetLevel = 'RETIRED' | 'OK' | 'NEAR_FULL' | 'FULL';
export const SUBNET_LEVELS: SubnetLevel[] = ['FULL', 'NEAR_FULL', 'OK', 'RETIRED'];

/** An IPv4 range addresses are handed out of; no two active subnets overlap. */
export interface Subnet {
  id: string;
  organisationId: string;
  name: string;
  cidr: string;
  network: string;
  broadcast: string;
  prefix: number;
  vlan?: number;
  siteId?: string;
  warnPercent: number;
  status: SubnetStatus;
  level: SubnetLevel;
  used: number;
  usable: number;
  free: number;
  usedPercent?: number;
  createdAt: string;
  updatedAt: string;
}

export interface SubnetInput {
  name: string;
  cidr: string;
  vlan?: number;
  siteId?: string;
  warnPercent: number;
}

export type AllocationStatus = 'ALLOCATED' | 'RELEASED';

/** One address handed out of a subnet; held by one allocation at a time. */
export interface IpAllocation {
  id: string;
  organisationId: string;
  subnetId: string;
  ip: string;
  assetId?: string;
  hostname?: string;
  status: AllocationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AllocationInput {
  subnetId: string;
  /** Left out: the lowest free address. */
  ip?: string;
  assetId?: string;
  hostname?: string;
}

// ---- Cloud cost registry (it-cloud-cost-service, ADR-030..033) ----

export type CloudProvider = 'AWS' | 'AZURE' | 'GCP' | 'OCI' | 'OTHER';
export const CLOUD_PROVIDERS: CloudProvider[] = ['AWS', 'AZURE', 'GCP', 'OCI', 'OTHER'];
/** One currency per account; amounts are never converted. */
export type CostCurrency = 'BRL' | 'USD' | 'EUR';
export const COST_CURRENCIES: CostCurrency[] = ['BRL', 'USD', 'EUR'];
/** Judged when read over the current month, never stored. */
export type CostLevel = 'PAUSED' | 'NO_DATA' | 'OK' | 'NEAR_BUDGET' | 'OVER_BUDGET';
export const COST_LEVELS: CostLevel[] = ['OVER_BUDGET', 'NEAR_BUDGET', 'OK', 'NO_DATA', 'PAUSED'];

/** A provider account with a monthly budget, and how its current month stands. */
export interface CloudAccount {
  id: string;
  organisationId: string;
  name: string;
  provider: CloudProvider;
  externalId: string;
  currency: CostCurrency;
  monthlyBudget: number;
  warnPercent: number;
  reportEveryHours: number;
  vendorId?: string;
  status: PolicyStatus;
  /** The month judged, as yyyy-MM. */
  month: string;
  level: CostLevel;
  spent?: number;
  /** A straight line from the days reported to the month's end. */
  projected?: number;
  usedPercent?: number;
  stale: boolean;
  lastReportedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CloudAccountInput {
  name: string;
  provider: CloudProvider;
  externalId: string;
  currency: CostCurrency;
  monthlyBudget: number;
  warnPercent: number;
  reportEveryHours: number;
  vendorId?: string;
}

/** What one day of an account cost, as the billing tool reported it. */
export interface CostReport {
  id: string;
  accountId: string;
  day: string;
  amount: number;
  reportedBy: string;
  reportedAt: string;
}

// ---- DR registry (it-dr-registry-service, ADR-030..033) ----

export type RecoveryStrategy = 'BACKUP_RESTORE' | 'PILOT_LIGHT' | 'WARM_STANDBY' | 'ACTIVE_ACTIVE';
export const RECOVERY_STRATEGIES: { value: RecoveryStrategy; label: string }[] = [
  { value: 'BACKUP_RESTORE', label: 'Restore from a backup' },
  { value: 'PILOT_LIGHT', label: 'Pilot light (a minimal copy kept running)' },
  { value: 'WARM_STANDBY', label: 'Warm standby (a scaled-down copy)' },
  { value: 'ACTIVE_ACTIVE', label: 'Active-active (a copy serving traffic)' },
];

/** The first that applies: judged when read, never stored. */
export type Readiness = 'PAUSED' | 'LAST_EXERCISE_FAILED' | 'OBJECTIVE_MISSED' | 'TEST_OVERDUE' | 'NEVER_TESTED' | 'READY';
export const READINESSES: Readiness[] = ['READY', 'NEVER_TESTED', 'TEST_OVERDUE', 'OBJECTIVE_MISSED', 'LAST_EXERCISE_FAILED', 'PAUSED'];

export type ExerciseKind = 'TABLETOP' | 'FAILOVER' | 'FULL_RECOVERY';
export const EXERCISE_KINDS: { value: ExerciseKind; label: string }[] = [
  { value: 'TABLETOP', label: 'Walk through the runbook' },
  { value: 'FAILOVER', label: 'Failover' },
  { value: 'FULL_RECOVERY', label: 'Full recovery' },
];
export type ExerciseOutcome = 'SUCCEEDED' | 'PARTIAL' | 'FAILED';
export const EXERCISE_OUTCOMES: ExerciseOutcome[] = ['SUCCEEDED', 'PARTIAL', 'FAILED'];
export type ExerciseFailureReason = 'RUNBOOK_OUTDATED' | 'DEPENDENCY_MISSING' | 'ACCESS_PROBLEM' | 'DATA_LOSS_EXCEEDED' | 'TIMEOUT' | 'OTHER';
export const EXERCISE_FAILURE_REASONS: ExerciseFailureReason[] = ['RUNBOOK_OUTDATED', 'DEPENDENCY_MISSING', 'ACCESS_PROBLEM', 'DATA_LOSS_EXCEEDED', 'TIMEOUT', 'OTHER'];

/** A promise about recovering one asset. Only a failover or a full recovery measures the objectives; a walk through the runbook counts as a pass for the schedule. */
/** A cloud resource of the inventory, as the discovery tool last said it was (cloud inventory ADR-030), judged when read: PRESENT, MISSING or GONE (ADR-032). */
export type ResourceProvider = 'AWS' | 'AZURE';
export const RESOURCE_PROVIDERS: ResourceProvider[] = ['AWS', 'AZURE'];
export type ResourceKind = 'COMPUTE' | 'DATABASE' | 'STORAGE' | 'NETWORK' | 'CONTAINER' | 'SERVERLESS' | 'OTHER';
export const RESOURCE_KINDS: ResourceKind[] = ['COMPUTE', 'DATABASE', 'STORAGE', 'NETWORK', 'CONTAINER', 'SERVERLESS', 'OTHER'];
export type ResourceState = 'RUNNING' | 'STOPPED' | 'TERMINATED';
export const RESOURCE_STATES: ResourceState[] = ['RUNNING', 'STOPPED', 'TERMINATED'];
export type ResourcePresence = 'PRESENT' | 'MISSING' | 'GONE';
export const RESOURCE_PRESENCES: ResourcePresence[] = ['MISSING', 'PRESENT', 'GONE'];

export interface CloudResource {
  id: string;
  organisationId: string;
  accountId: string;
  provider: ResourceProvider;
  externalId: string;
  name: string;
  kind: ResourceKind;
  region: string;
  state: ResourceState;
  tags: Record<string, string>;
  presence: ResourcePresence;
  firstSeenAt: string;
  lastSeenAt: string;
  updatedAt: string;
}

export interface ResourceSummary {
  total: number;
  byProvider: Record<string, number>;
  byKind: Record<string, number>;
  byState: Record<string, number>;
  byPresence: Record<string, number>;
}

export interface RecoveryPlan {
  id: string;
  organisationId: string;
  name: string;
  assetId: string;
  strategy: RecoveryStrategy;
  rtoMinutes: number;
  rpoMinutes: number;
  testEveryDays: number;
  /** An identifier (an article id, a document number), never a sentence. */
  runbookRef?: string;
  status: PolicyStatus;
  readiness: Readiness;
  nextExerciseDueAt?: string;
  /** Unknown (left out) until a failover or a full recovery passed. */
  rtoMet?: boolean;
  /** Unknown until that pass said how much data it lost. */
  rpoMet?: boolean;
  lastExerciseAt?: string;
  lastOutcome?: ExerciseOutcome;
  lastPassedAt?: string;
  lastMeasuredAt?: string;
  lastMeasuredMinutes?: number;
  lastMeasuredDataLossMinutes?: number;
  createdAt: string;
  updatedAt: string;
}

export interface RecoveryPlanInput {
  name: string;
  assetId: string;
  strategy: RecoveryStrategy;
  rtoMinutes: number;
  rpoMinutes: number;
  testEveryDays: number;
  runbookRef?: string;
}

export interface RecoveryExercise {
  id: string;
  planId: string;
  kind: ExerciseKind;
  outcome: ExerciseOutcome;
  startedAt: string;
  finishedAt: string;
  durationMinutes: number;
  dataLossMinutes?: number;
  failureReason?: ExerciseFailureReason;
  reportedBy: string;
  reportedAt: string;
}

export interface RecoveryExerciseInput {
  planId: string;
  kind: ExerciseKind;
  outcome: ExerciseOutcome;
  startedAt: string;
  finishedAt: string;
  dataLossMinutes?: number;
  failureReason?: ExerciseFailureReason;
}

// ---- Procurement (it-procurement-service, ADR-030..034) ----

export type OrderStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'ORDERED' | 'CANCELLED';
export const ORDER_STATUSES: OrderStatus[] = ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'ORDERED', 'CANCELLED'];
export type OrderFulfilment = 'NOT_ORDERED' | 'NONE' | 'PARTIAL' | 'COMPLETE';
export const ORDER_FULFILMENTS: OrderFulfilment[] = ['NONE', 'PARTIAL', 'COMPLETE'];
export type LineCategory = 'HARDWARE' | 'SOFTWARE' | 'CLOUD' | 'SERVICES' | 'SUPPLIES' | 'OTHER';
export const LINE_CATEGORIES: LineCategory[] = ['HARDWARE', 'SOFTWARE', 'CLOUD', 'SERVICES', 'SUPPLIES', 'OTHER'];

export interface OrderLine {
  lineNo: number;
  category: LineCategory;
  item: string;
  quantity: number;
  unitPrice: number;
  received: number;
  remaining: number;
}

/** A purchase order, with what was received and whether the delivery is late, judged when read (ADR-031). */
/** Every order counted by the service: a status with none is left out. */
export interface OrderSummary {
  total: number;
  byStatus: Partial<Record<OrderStatus, number>>;
  late: number;
}

export interface PurchaseOrder {
  id: string;
  organisationId: string;
  reference: string;
  vendorId: string;
  requesterId: string;
  currency: CostCurrency;
  lines: OrderLine[];
  total: number;
  expectedOn?: string;
  status: OrderStatus;
  approvalRequestId?: string;
  fulfilment: OrderFulfilment;
  late: boolean;
  orderedAt?: string;
  createdAt: string;
  updatedAt: string;
}

/** An approval band (procurement ADR-036): in this currency, from this amount up, an order is sent for approval against this policy. */
export interface ApprovalBand {
  id: string;
  organisationId: string;
  currency: CostCurrency;
  fromAmount: number;
  policyId: string;
  status: 'ACTIVE' | 'RETIRED';
  createdAt: string;
  createdBy: string;
  retiredAt?: string;
  retiredBy?: string;
}

export interface ApprovalBandInput {
  currency: CostCurrency;
  fromAmount: number;
  policyId: string;
}

export interface OrderLineInput {
  category: LineCategory;
  item: string;
  quantity: number;
  unitPrice: number;
}

export interface PurchaseOrderInput {
  reference: string;
  vendorId: string;
  requesterId: string;
  currency: CostCurrency;
  expectedOn?: string;
  lines: OrderLineInput[];
}

export interface OrderReceipt {
  lineNo: number;
  deliveryRef: string;
  quantity: number;
  receivedAt: string;
  reportedBy: string;
}

// ---- Quick Install (it-install-kit): install kits, install reports and the stick definition. No machine, no secret.
export const INSTALL_KIT_FAMILIES = ['WINDOWS', 'LINUX', 'RECOVERY'] as const;
export type InstallKitFamily = (typeof INSTALL_KIT_FAMILIES)[number];
export type InstallKitRole = 'WORKSTATION' | 'SERVER' | 'TOOL';
export type InstallKitStatus = 'ACTIVE' | 'RETIRED';
export type InstallOutcome = 'SUCCEEDED' | 'PARTIAL' | 'FAILED';

export interface InstallKit {
  id: string;
  organisationId: string;
  name: string;
  family: InstallKitFamily;
  role: InstallKitRole;
  language: 'EN' | 'PT';
  systemId: string;
  machineClass: string;
  revision: number;
  status: InstallKitStatus;
  createdAt: string;
  updatedAt: string;
}

export interface InstallReport {
  id: string;
  organisationId: string;
  kitId: string;
  kitRevision: number;
  addOnVersion: string;
  outcome: InstallOutcome;
  warnings: number;
  assetId?: string;
  occurredAt: string;
  createdAt: string;
  reportedBy: string;
}

export interface StickDefinition {
  organisationId: string;
  kitCount: number;
  systems: { systemId: string; family: InstallKitFamily; role: InstallKitRole; kits: { kitId: string; name: string; language: 'EN' | 'PT'; machineClass: string; revision: number }[] }[];
}

// ---- promises (platform ADR-001: every registry answers the same shape)

export type PromiseVerdict = 'KEPT' | 'BROKEN' | 'NOT_JUDGED';

/** One promise as a registry judges it when it is read. `code` is there only when it is broken. `changedAt` is when its facts last changed, not since when it is broken. */
export interface RegistryPromise {
  id: string;
  name: string;
  assetId?: string;
  verdict: PromiseVerdict;
  code?: string;
  status: string;
  changedAt: string;
}

/** Codes that warn about something that has not happened yet. */
export const NOTICE_CODES: string[] = ['AGREEMENT_EXPIRING'];

// ---- access keys (party-authentication ADR-025)

export type AccessKeyStatus = 'ACTIVE' | 'EXPIRED' | 'REVOKED';

/** A key that lets a program read the platform as the person who made it, for 90 days. */
export interface AccessKey {
  id: string;
  name: string;
  status: AccessKeyStatus;
  createdAt: string;
  expiresAt: string;
}

/** What creating a key answers: the only time the key itself is there. */
export interface CreatedAccessKey {
  id: string;
  name: string;
  accessKey: string;
  createdAt: string;
  expiresAt: string;
}
