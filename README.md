# thinklab-web

Web app v1 for the ThinkLab platform: the first screen a non-technical person can use. It talks only to the
platform gateway. The main ones:

| Screen | What it does | Backed by |
|---|---|---|
| **What is broken** | The first page after signing in: every promise that a registry judges as broken (backups, recovery, patches, capacity, cloud inventory, vendors, licences and procurement), each one a link to the item. A registry that does not answer is named, and one that the edition does not have is left out. Someone who only opens requests lands on the requests instead. | the `promises/retrieve` route of the eight registries (thinklab-platform ADR-001) |
| **Assets** | List, filter and search assets (the service searches, by name or serial number), open one to see its specifications and audit log, move it through its lifecycle (only legal transitions are offered). | `it-asset-registry` |
| **Discovery** | Review queue: claim a discovered item, set its category, ignore it, or promote it into a real asset. A refused promotion shows the schema violations the registry returned. | `it-discovery` (and `ci-type-catalog` through the registry) |
| **AI assistants** | The access keys with which an AI assistant reads the platform for whoever is signed in: create one (it is shown once, with the command for Claude Code), see until when each is valid, cancel one. Only with an account, and not for someone who only reads or only opens requests. | `party-authentication` (the keys) and `platform-mcp` (the server they open) |
| **Topology** | The dependency graph drawn left to right (dependents on the left), and a **blast radius** for any node: pick a node, a direction (upstream = what a failure there would hit) and a hop limit, and the reached nodes light up by distance. | `it-topology-graph` |

The **Quick Install** screen (`/quick-install`) is the web face of the add-on [thinklab-quickinstall](https://github.com/fernan-89/thinklab-quickinstall), an unattended Ventoy install stick: it lists the systems, languages and editions the stick can install, its rules and its known limits. It shows a bundled, sanitised catalog of what the stick can install (`src/quickinstall/kits.ts`) and, from the `it-install-kit` service, the kits, the stick definition and the install reports of the organisation; keep that file in step with the add-on's `config/catalog.json` when the add-on changes.

## Sign-in

Two modes on the login page:

- **Local stack** (platform running with security off, the default): enter an organisation id and your name. They are sent as
  `X-Tenant-Id` and `X-Executor`, and your name lands in every audit entry.
- **Account** (security on): organisation id, email and password go to `party-authentication`; the access token is then sent as a
  bearer token and the gateway derives the tenant and identity from it.

The session lives in `sessionStorage` (gone when the tab closes).

## Running

Needs the platform gateway on `http://localhost:8088` (see `thinklab-platform`).

```bash
npm install
npm run dev        # http://localhost:5173, /api is proxied to the gateway
```

Another gateway: `THINKLAB_GATEWAY_URL=http://host:port npm run dev`.

The browser only ever calls `/api/...`. Vite's dev server and, in the container, nginx forward that to the gateway with the
prefix stripped, so there is no CORS setup and no gateway URL baked into the bundle.

With Docker, `thinklab-platform`'s `docker-compose.yml` has a `web` service on `http://localhost:3000`, behind a compose profile: `docker compose --profile web up -d --build`.

## Checks

```bash
npm run typecheck
npm test           # vitest + Testing Library, API calls faked at the fetch boundary
npm run build
```

CI runs the same three on every push.

## Layout

```
src/api/        fetch client (tenant/executor/bearer headers, RFC 7807 -> ProblemError), per-service wrappers, DTO types
src/auth/       session context
src/i18n/       the PT/EN dictionaries (en.ts is the source, pt.ts is typed against it), the provider and the helpers for statuses, actions and option labels
src/components/ layout, the rail (language and theme switch), feedback banners, and what the screens share: tables, details, forms, the screen of a registry
src/pages/      one file per screen
src/topology/   layered graph layout (pure, tested) and the SVG view
src/theme.ts    system / light / dark, kept in this browser
```

## The screens of the registries

A registry whose screen is some numbers, a list with filters, a detail and a form is a `<RegisterPage>`: the page in `src/pages/` says what is its own (the numbers, the filters, the columns, the form, the detail) and `src/components/RegisterPage.tsx` makes them work together. `Capacity.tsx` is the example to copy. The filters are typed by what the service takes, so a filter it does not know does not compile. The smaller pieces (`ItemTable`, `SelectFilter`, `DetailPanel`, `DetailTable`, `AuditTrail`, `FormCard`, `TextField`, `SelectField`, `useAction`) serve any other screen, and what people work on (incidents, problems, requests) shares `Ticket.tsx`: who has it, the comments and what an action asks before it is done.

The open item is kept in the address (`useSelectedItem`), on every screen that opens one: a link opens it, a reload keeps it, and going back closes it. From 1100 px on its detail is beside the list; below that it lies over the list, on a phone over the whole screen, and Close, Escape or going back returns to the list. The topology is the exception: its panel explains the graph, so it stays under it.

## Long lists

The services that keep the work of the day (incidents, requests, assets and the like) answer a list 100 at a time, newest first, with the next part in the `Link` header. `useList` reads the first part and `<LoadMore>` adds the next; `<Shown>` says how many are on the screen and that there are more. What is only right with all of it (the topology graph, the search in the stock) reads every part with `everyPart`. The registries' histories have a ceiling and no next part: `getFirst` asks for one more than it shows, to know whether to say that there are more.

## Languages and theme

The app speaks Portuguese (Brazil) and English; the rail at the left edge (bottom right on a narrow window) switches the language and the theme. With no choice made, the browser's language and the system's colour scheme decide.

- `src/i18n/en.ts` holds every text with a key (`{name}` marks a value filled in); `pt.ts` is typed `Record<MessageKey, string>`, so the compiler names a key that is missing in Portuguese. Use `const { t } = useI18n()` and `t('key', { name })`.
- Text that is not ours is shown as it arrives: error titles and details from the services, asset categories, and technical values such as `AWS` or `USD`.
- Enum values (statuses, levels, kinds) go through `status()`, `enumValue()` or `label()` (`statusPt`, `labelPt` and `actionPt` map the English text to Portuguese); English keeps the API's own text. Tests fail when a status with a colour class, an action label or an option of the tables in `api/types.ts` has no Portuguese.
- Dates use `locale` (`pt-BR` or `en-GB`) from `useI18n()`.
- The Portuguese was written by the developers of this app and has not been reviewed by a native speaker of the audience.

## Known limits (v1)

- Read and review only: assets, discovered items and graph nodes/edges are not created from the UI (collectors and the API do that).
- The Asset FSM buttons mirror the backend rules in `src/api/services.ts`; the API remains the authority and its refusal is shown.
- The graph is drawn with a small built-in layout, fine for tens of nodes; a large graph needs a proper graph library.
- No token refresh: when the access token expires, sign in again.

## License

Licensed under the [PolyForm Strict License 1.0.0](LICENSE): you may read and use this software for noncommercial purposes only. Modifying it, creating derivative works, redistributing it and any commercial use are not permitted without a separate written license. This software is not open source.
