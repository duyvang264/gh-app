# Gold Health · Frontend

Use Node 24.24.0 from .nvmrc and install npm with `npm install --global npm@11.21.3`.
Run `npm ci`, `npm run typecheck`, `npm test` and `npm run build` in order.

Run `npm run dev:fixture` and open /patients. Follow the synthetic record to detail and edit, or open /patients/new. Changes stay in memory until reload. Use the synthetic fixture to create, edit, deactivate, reactivate and soft-delete records. The in-memory REST transport is development-only. Tests exercise both ALPHA and BETA.

Normal startup uses the configured OIDC issuer. Follow the [Frontend Integration Guide](#frontend-integration-guide) for local login. Never derive permissions or tenant from navigation. The API must enforce authorization. Configure VITE_API_BASE_URL as a same-origin path such as /api/v1 without a trailing slash. Keep secrets out of Vite variables. Serve SPA routes with an index.html fallback and forward API paths separately.

The Frontend workflow checks main, fe-02 and fe-03 pushes and pull requests on Ubuntu 24.04. Fixture tests do not exercise Keycloak or a live backend.

## FE-02 · Component review

Install Google Chrome for browser tests. Run `npm run storybook` and visit http://127.0.0.1:6006. Run `npm run test:components` for Vitest browser stories at 390, 768 and 1024 pixels, then `npm run build-storybook` for the static catalog. The browser provider uses Chrome on the Ubuntu runner. Only Storybook tests run in the browser here.

App and preview import [one theme](src/theme.css). GoldHealth owns its 67 bindings, including explicit md and lg breakpoints. Use the type utilities and semantic classes in [the components](src/components/ui). Inter and JetBrains Mono are served locally. Keep changes in sync with section 2 of goldhealth-design/docs/DESIGN_SYSTEM_RULES.md.

| GoldHealth spec slug | OpenPencil reference | React and Storybook |
| --- | --- | --- |
| button | [Button Board](docs/fe-02/button-board.png) | [Button](src/components/ui/Button.tsx) · [stories](src/components/ui/Button.stories.tsx) |
| form-field | [FormField Board](docs/fe-02/form-field-board.png) | [FormField](src/components/ui/FormField.tsx) + [Input](src/components/ui/Input.tsx) · [stories](src/components/ui/FormField.stories.tsx) |
| table | [Table Board](docs/fe-02/table-board.png) | [Table](src/components/ui/Table.tsx) + [Badge](src/components/ui/Badge.tsx) · [stories](src/components/ui/Table.stories.tsx) |
| modal | [Modal Board](docs/fe-02/modal-board.png) | [Modal](src/components/ui/Modal.tsx) + [Tooltip](src/components/ui/Tooltip.tsx) · [stories](src/components/ui/Modal.stories.tsx) |

These are existing reference exports. Find each source under design-system/components/{slug}/README.md and design-model/{slug}.json in goldhealth-design. Use a boolean loading prop across both idle and pending renders to reserve spinner space. Table delegates sorting and pagination to its caller. Pass the record identifier and a controlled open state for asynchronous Modal actions.

The [shadcn configuration](components.json) uses the default registry. Review `npx shadcn view button input table dialog tooltip` and `npx shadcn add button input table dialog tooltip --dry-run` before updates. The local adaptations use GoldHealth names, variants and token classes, Radix Dialog and Tooltip, and the local cn helper. Avoid overwriting these files with a second set of primitives.

Optional MCP checks use `GH_STORYBOOK_MCP=1 npm run storybook` with http://127.0.0.1:6006/mcp and `npx shadcn mcp` over stdio. No MCP client or service is required for builds.

## FE-03 · Patient fixture review

Run `npm run dev:fixture` and open /patients. Use the Patient/Registry stories for read restrictions, create-only access, a stale edit, a blocked deletion, empty results and server failures. All examples are synthetic. The record ending in 003 simulates blocked deletion. Fixture audit and FHIR views are illustrative subsets. No browser storage is used.

Pass the trusted MRN issuer URI as the App issuer prop alongside each immutable session, or set VITE_MRN_SYSTEM for a single issuer. This is the identifier namespace, never a tenant selector. Editing requires the issuer. The API remains responsible for field filtering, confirming issuer ownership, version checks, audit and preserving protected data on replacement. The fixture runs independently of the live identity provider and backend.

## FE-04 synthetic browser tests

After npm ci, run `npx playwright install --only-shell chromium` and `npm run test:e2e`.
Playwright starts its own development server on 127.0.0.1 port 4177.
Each test gets isolated ALPHA and BETA stores. Tabs within a test share those
stores for concurrent edits. Only synthetic identities and records are allowed.
This suite exercises browser behavior independently of Keycloak and backend CI.

The independent GitHub Actions job `e2e-fixture` installs Chromium with Linux
dependencies. On failure it retains only synthetic trace archives for three days.
Inspect a failure locally with `npx playwright show-trace test-results/<case>/trace.zip`.
Never point this harness at live data or supply real credentials.

## Frontend Integration Guide

Use a disposable development realm and synthetic patients. Start the [local Keycloak and PostgreSQL stack](../gh-fhir-core/README.md#frontend-handoff-status) in the sibling backend checkout. Use the existing running services if available. For a fresh environment follow that guide for Keycloak 26.8.4 and the certificate, then run these commands from gh-fhir-core in separate terminals.

```sh
sh src/test/keycloak-dev.sh
```

```sh
export GH_KEYCLOAK_TEST_DIR="$PWD/target/kcdev"
export PG17_BIN=/opt/homebrew/opt/postgresql@17/bin
python3 -B src/test/keycloak.py "$GH_KEYCLOAK_TEST_DIR" provision
mvn package
sh src/test/pg17.sh --serve -o
```

Use the local PostgreSQL 17 bin directory and provision only once for a new realm. The runner creates an isolated database and starts HTTPS on 127.0.0.1:8444. Stopping the runner discards that database. The certificate expires after three days. Trust only the local development certificate for interactive Keycloak login.

From gh-app, install the locked dependencies with Node 24.24.0 and npm 11.21.3. Use one Vite server on 127.0.0.1:5173. If the handoff proxy is already running, reuse it and restart it after editing the public environment values.

```sh
npm ci
cp -n .env.example .env.local
npm run dev:live
```

The [local example](.env.example) configures the exact HTTPS issuer, same-origin REST prefix and tenant-specific MRN namespaces. The live proxy forwards /api/v1 and /fhir using the local certificate for TLS verification. Deploy with the environment's HTTPS issuer, trusted MRN systems, SPA fallback for /oidc/callback and same-origin routes. Keep development values out of production.

Open http://127.0.0.1:5173/patients. Keycloak uses public client gh-app with authorization code, PKCE S256, state, nonce and audience gh-fhir-core. Use http://127.0.0.1:5173/oidc/callback for login and logout redirects and http://127.0.0.1:5173 for the allowed origin. Tokens stay in memory. Session storage holds transient OIDC request state. A reload of a protected route uses Keycloak SSO to authorize a fresh session. The app requests a refresh 45 seconds before expiration. A failed refresh, API 401 or 403 clears the workspace. Logout broadcasts a clear signal across tabs.

Use the generated passwords from the private backend fixture directory. The two admins operate within their respective tenants. The ALPHA editor can read, search by family and edit ordinary fields. The ALPHA auditor has only audit permission and sees a forbidden Patient screen. Switch tenants by signing out and signing in with another account. The API resolves membership and intersects effective permissions on each request. The UI uses the token's client roles as an upper bound.

### Patient requests

The [contract](../goldhealth-documentation/resources/patient/api.md) and [backend examples](../gh-fhir-core/README.md#frontend-handoff-status) cover the payloads. The browser adds the bearer header. Examples below use paths relative to /api/v1/patients and a synthetic record.

| Request | Expected result |
| --- | --- |
| GET ?page=0&size=20&sort=family,asc&sort=given,asc | Authorized content and page totals. Use q or identifier only with read-sensitive. |
| POST with `{"names":[{"family":"Synthetic"}]}` | 201 with UUID, server-generated MRN and version 1 |
| GET /{id} | Detail with the current version. A foreign UUID returns 404. |
| PUT /{id} with If-Match `W/"1"` and `{"names":[{"family":"Synthetic Updated"}]}` | 200 with the next version. A stale version returns 409 GH-PAT-004. |
| POST /{id}/deactivate, POST /{id}/activate or DELETE /{id} | Send the latest If-Match and a reason. Refresh list and detail after success. |
| GET /{id}/audit or GET /fhir/Patient/{id} from the origin | Audit requires read-audit. FHIR uses the same patient UUID and authorized projection. |

### Live verification

Run `npx playwright install --only-shell chromium` once. Use `npm run test:live` with the live proxy running. The separate [configuration](playwright.live.config.ts) pins the test certificate in Chromium and disables traces, screenshots, video and retained failure artifacts. The [suite](e2e-live/patient.spec.ts) reads passwords only at runtime. Use GH_KEYCLOAK_TEST_DIR to override the private fixture directory. Do not set credentials in Vite variables or enable browser debug logging.

For the membership test, set GH_FE04_PG_WORK to the exact private temporary directory created by the native pg17.sh --serve run. Use only the disposable cluster serving this backend. The test checks the cluster and synthetic editor, temporarily revokes membership and restores it in a finally block. Without that variable the case is skipped.

```sh
GH_FE04_PG_WORK=/path/to/gh-spike.XXXXXXXX npm run test:live
```

**2027-01-01 · Local evidence.** Branch fe-04-live based on 2feec2e, backend 31f529b, PostgreSQL 17.12, Keycloak 26.8.4 and Playwright 1.66.1. Typecheck, 37 unit tests, 105 Storybook tests, production build, 12 fixture tests and 12 live tests passed. The live run used four synthetic accounts, 21 records for pagination, concurrent edits, real refresh with an advanced browser clock and an active membership revocation. Both proxies returned 401 without authentication. The 401 client callback was also checked in unit tests.

**Remaining items.** An ad hoc Biome 2.6.12 scan found the same 26 errors on HEAD and the working tree, including CSS parser diagnostics for Tailwind. The project has no configured lint script. Vite reported a bundle size warning. A syntactically valid mailto URI passes the client URL check but the server rejects it with GH-PAT-030. The form displays the server error and retains the draft. Review local URL validation against the contract and run CI on the reviewed changes. FE-04 remains In Progress pending review and CI for the live changes.
