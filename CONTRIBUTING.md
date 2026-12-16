# Contributing

Agent Relay is an experimental single-host project. The UI is currently Chinese. Source and issue templates are available at [darelikz/Agent-Relay](https://github.com/darelikz/Agent-Relay); source publication is not a supported release. Start with the [documentation index](docs/README.md).

## Development

Use Node.js >=22.15.1 and pnpm 10.29.3. Install with `pnpm install --frozen-lockfile`, then `pnpm dev`. Do not share ports with an already running instance.

Before proposing a change run `pnpm test`, `pnpm test:tooling`, `pnpm typecheck`, `pnpm build`, and `pnpm build:server`. Install Chromium with `pnpm exec playwright install chromium` and run the relevant `verify:api`, `verify:ui`, or `verify:deployment` suite. Real-runtime and real-MCP scripts are opt-in: they may start authenticated host tools and incur costs.

See [TESTING.md](TESTING.md) for portable isolated browser, clean-install and publication checks. Public source preparation excludes internal recovery/task/vendor materials; do not add them back or expose raw `.acceptances/` data. [PUBLICATION.md](docs/PUBLICATION.md) separates source publication from release/production gates.

## Directory Map

| Directory | Responsibility |
| --- | --- |
| `apps/web/src/components` | Reusable forms, management and workbench UI |
| `apps/web/src/App.tsx` | Current session, Workspace state, SSE, actions and views; planned split |
| `apps/server/src/index.ts` | Current HTTP routes and orchestration; planned split |
| `apps/server/src/state.ts` | Domain mutations and invariants |
| `apps/server/src/stateCommit.ts` | Serialized immutable drafts and persistence-before-notify |
| `apps/server/src/authorization.ts` | Membership, role and public-state filtering |
| `packages/core/src` | Shared types, runtime contract, templates |
| `packages/runtime-shell` | Bounded CLI subprocess lifecycle |
| `adapters` | CLI command/output adapters |
| `scripts` | Isolated acceptance, backup, development and build tools |

## Add an API

Follow an existing route in `apps/server/src/index.ts`. Validate JSON and fields, authenticate, check Workspace membership and resource ownership, then mutate through the serialized store. Persist before returning success or notifying SSE. Never bypass the commit boundary or disclose stored secrets. Add domain tests and isolated HTTP permission/error tests; include Viewer and cross-Workspace denial. The proposed router/service interfaces in design docs are not implemented APIs.

## Add an Event

Extend `TopicEventType` in `packages/core/src/types.ts`, produce the event at the successful domain/commit boundary, and update presentation and tests. Preserve existing persisted values. Do not add secrets or full sensitive prompts to audit logs. A new event is not a new authorization grant.

## Add a Runtime Adapter

Implement the shared `RuntimeAdapter` and `RuntimeHandle` contract using `packages/runtime-shell` where appropriate. Support streamed logs, completion, errors, timeout and bounded stop. Add the workspace package, server dispatch/status mapping, core RuntimeName, UI selection and tests together. Do not enable permission-bypass flags. Test command parsing with fixtures; label real-model evidence separately from fake E2E.

## Pull Requests

Keep changes focused. Explain behavior, migration and permission impact, include commands/results and screenshots for UI changes. Preserve the existing quality gates; do not skip tests or weaken assertions. Never commit `.data`, `.acceptances`, credentials, cookies or private CLI settings. Use concise commits such as `fix: ...`, `feat: ...`, `docs: ...`, or `test: ...`; do not create releases without maintainer approval. Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).
