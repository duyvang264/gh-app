# Gold Health · FE-01

Use Node 24.24.0 from .nvmrc and install npm with `npm install --global npm@11.21.3`.
Run `npm ci`, `npm run typecheck`, `npm test` and `npm run build` in order.

Run `npm run dev:fixture` and open /patients. Follow the synthetic record to detail and edit, or open /patients/new. Create and edit are route shells. No writes are enabled. The in-memory REST transport is development-only. Tests exercise both ALPHA and BETA.

Normal startup is signed out pending identity integration. Supply an immutable authenticated Session to App from the identity provider and replace it on session changes. Never derive permissions or tenant from navigation. The API must enforce authorization. Configure VITE_API_BASE_URL as a same-origin path such as /api/v1 without a trailing slash. Keep secrets out of Vite variables. Serve SPA routes with an index.html fallback and forward API paths separately.

The Frontend workflow checks main pushes and pull requests on Ubuntu 24.04. Fixture tests do not exercise Keycloak or a live backend.
