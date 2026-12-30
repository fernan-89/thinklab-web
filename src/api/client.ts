export interface Session {
  organisationId: string;
  executor: string;
  /** Shown in the header only; never sent to the platform (the executor header carries the pseudonymous token subject). */
  displayName?: string;
  /** Present when the platform runs with security on; the gateway then derives tenant and executor from it. */
  accessToken?: string;
  /** The session came from a federated (SSO) sign-in: its refresh token is an HttpOnly cookie the page cannot read, and the access token is kept in memory only. */
  sso?: boolean;
  /** When the access token expires (ms since the epoch), so it is refreshed before it does. */
  expiresAt?: number;
}

/** An RFC 7807 problem document as every platform service emits it (plus the platform's `error_code`/`violations`). */
export class ProblemError extends Error {
  constructor(
    readonly status: number,
    readonly title: string,
    readonly detail: string | undefined,
    readonly errorCode: string | undefined,
    readonly violations: string[],
  ) {
    super(detail ?? title);
    this.name = 'ProblemError';
  }
}

type Query = Record<string, string | number | undefined>;

interface RequestOptions {
  body?: unknown;
  query?: Query;
  /** Extra headers, e.g. a different X-Executor. */
  headers?: Record<string, string>;
}

/** One part of a list: what it has, whether there is more, and where the next part starts when the service can be asked for it. */
export interface Page<T> {
  items: T[];
  more: boolean;
  next?: string;
}

/** Which part of a list to ask for: the first one, of the size the service chooses, unless it says otherwise. */
export interface Part {
  limit?: number;
  cursor?: string;
}

export function buildUrl(baseUrl: string, path: string, query?: Query): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  const qs = params.toString();
  return `${baseUrl}${path}${qs ? `?${qs}` : ''}`;
}

/** Where the next part of a list starts, from the `Link` header of this one. Only the cursor is taken from it: the address asked for is always the client's own. */
export function nextCursor(link: string | null): string | undefined {
  const next = /<([^>]*)>\s*;[^,]*\brel="?next\b/.exec(link ?? '')?.[1];
  return next === undefined ? undefined : new URL(next, 'http://list').searchParams.get('cursor') ?? undefined;
}

export class ApiClient {
  /** Called when the platform refuses an access token this client sent (401): the token has expired or was revoked. */
  onUnauthorized?: () => void;

  constructor(
    private readonly getSession: () => Session | null,
    private readonly baseUrl = '/api',
    private readonly fetchImpl: typeof fetch = (...args) => fetch(...args),
  ) {}

  get<T>(path: string, query?: Query): Promise<T> {
    return this.request<T>('GET', path, { query });
  }

  /** One part of a list that comes in parts (service kit ADR-018). */
  async getPage<T>(path: string, query?: Query, part: Part = {}): Promise<Page<T>> {
    const response = await this.send('GET', path, { query: { ...query, ...part } });
    const next = nextCursor(response.headers.get('Link'));
    return { items: (await read<T[]>(response)) ?? [], more: next !== undefined, next };
  }

  /** The first `limit` of a list that has a ceiling and no next part. One more is asked for, which is not given back: it says that there is more. */
  async getFirst<T>(path: string, query: Query, limit: number): Promise<Page<T>> {
    const items = await this.get<T[]>(path, { ...query, limit: limit + 1 });
    return { items: items.slice(0, limit), more: items.length > limit };
  }

  post<T>(path: string, body?: unknown, options: RequestOptions = {}): Promise<T> {
    return this.request<T>('POST', path, { ...options, body });
  }

  put<T = void>(path: string, body?: unknown, options: RequestOptions = {}): Promise<T> {
    return this.request<T>('PUT', path, { ...options, body });
  }

  async request<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
    return (await read<T>(await this.send(method, path, options))) as T;
  }

  private async send(method: string, path: string, options: RequestOptions): Promise<Response> {
    const session = this.getSession();
    const headers: Record<string, string> = { Accept: 'application/json', ...options.headers };
    if (session) {
      headers['X-Tenant-Id'] = session.organisationId;
      headers['X-Executor'] ??= session.executor;
      if (session.accessToken) headers.Authorization = `Bearer ${session.accessToken}`;
    }
    let body: string | undefined;
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.body);
    }

    const response = await this.fetchImpl(buildUrl(this.baseUrl, path, options.query), { method, headers, body });
    if (response.status === 401 && headers.Authorization) this.onUnauthorized?.();
    if (!response.ok) throw await toProblem(response);
    return response;
  }
}

async function read<T>(response: Response): Promise<T | undefined> {
  const text = await response.text();
  return text ? (JSON.parse(text) as T) : undefined;
}

async function toProblem(response: Response): Promise<ProblemError> {
  let json: Record<string, unknown> = {};
  try {
    json = await response.json();
  } catch {
    // not a problem document (e.g. a proxy error page): fall back to the status line
  }
  const violations = Array.isArray(json.violations) ? json.violations.map(String) : [];
  return new ProblemError(
    response.status,
    typeof json.title === 'string' ? json.title : response.statusText || `HTTP ${response.status}`,
    typeof json.detail === 'string' ? json.detail : undefined,
    typeof json.error_code === 'string' ? json.error_code : undefined,
    violations,
  );
}
