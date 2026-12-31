# Gold Health · Frontend

Use Node 24.24.0 from .nvmrc and install npm with `npm install --global npm@11.21.3`.
Run `npm ci`, `npm run typecheck`, `npm test` and `npm run build` in order.

Run `npm run dev:fixture` and open /patients. Follow the synthetic record to detail and edit, or open /patients/new. Changes stay in memory until reload. Use the synthetic fixture to create, edit, deactivate, reactivate and soft-delete records. The in-memory REST transport is development-only. Tests exercise both ALPHA and BETA.

Normal startup is signed out pending identity integration. Supply an immutable authenticated Session to App from the identity provider and replace it on session changes. Never derive permissions or tenant from navigation. The API must enforce authorization. Configure VITE_API_BASE_URL as a same-origin path such as /api/v1 without a trailing slash. Keep secrets out of Vite variables. Serve SPA routes with an index.html fallback and forward API paths separately.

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

Pass the trusted MRN issuer URI as the App issuer prop alongside each immutable session, or set VITE_MRN_SYSTEM for a single issuer. This is the identifier namespace, never a tenant selector. Editing requires the issuer. The API remains responsible for field filtering, confirming issuer ownership, version checks, audit and preserving protected data on replacement. This branch does not connect a live identity provider or backend.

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
