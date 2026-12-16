# Testing

Use Node >=22.15.1 and pnpm10.29.3. Only pnpm-lock.yaml is maintained; do not install with npm. Unit tests use Node's test runner and TypeScript via tsx. Browser suites use Playwright.

```bash
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm test
pnpm test:tooling
pnpm typecheck
pnpm build
pnpm build:server
pnpm verify:publication
```

## Isolated Application Suites

No pre-existing accounts, localhost5173 server or model credentials are required. Each suite creates synthetic data in ignored `.acceptances/`, starts its own server and stops it on exit. CLI/MCP fixtures do not prove real-model behavior.

```bash
pnpm verify:api
pnpm verify:ui
pnpm verify:conversation
pnpm verify:conversation-layout
pnpm verify:shared-memory
pnpm verify:multipage
pnpm verify:deployment
AGENT_RELAY_VERIFY_BUNDLE=1 pnpm verify:deployment
pnpm verify:capabilities
pnpm verify:mcp
pnpm verify:mcp-tool-call
pnpm verify:memory
pnpm verify:memory-injection
```

The UI/chat suites assert development state is unchanged; do not run real UI acceptance concurrently because it explicitly adds data to the active instance. `AGENT_RELAY_CHROMIUM_PATH` optionally selects an existing compatible Chromium executable. Omit it on a normal Playwright installation. Linux may need `pnpm exec playwright install --with-deps chromium`.

## Clean Public Source Installation

`pnpm verify:clean-install` copies the same selection as the public source package into a temporary directory, installs from the official registry using an empty local store, then tests/types/builds and verifies native recovery. It needs network access; it does not use the maintainer's pnpm store or existing accounts. Temporary files and reports are retained for inspection.

## Real Runtime Verification

These are opt-in and can incur model/network costs. Configure/authenticate a host CLI first. Runtime availability is only version detection.

```bash
AGENT_RELAY_REAL_RUNTIME=opencode pnpm verify:real-conversation
# Against an explicitly started development server; adds synthetic accounts/team:
AGENT_RELAY_HEADFUL=1 AGENT_RELAY_CHROMIUM_PATH=/path/to/full/chromium pnpm verify:real-ui-conversation
```

The latter opens two independent visible incognito browser processes and verifies direct messages and fresh-Topic reviewed memory recall. Use a full Chromium binary, not a headless shell, for visible recording. Raw state/logs/passwords/cookies are never public evidence. See [evidence](docs/EVIDENCE.md).

## Dependency And Publication Checks

```bash
pnpm audit --registry=https://registry.npmjs.org
pnpm verify:publication
pnpm prepare:github
```

Publication validation checks selected file exclusions, relative Markdown links and common credential patterns, not every possible secret or exploit. The output is a local source tarball plus manifest under ignored`.release/`; nothing is uploaded. Actual remote CI, Docker and independent review are separate release gates in [PUBLICATION](docs/PUBLICATION.md).

The environment tests verify root `.env` loading, shell precedence, missing-file behavior, and `.env.example` as the only template with expected application defaults. Publication tests exclude other environment files and redundant blog copies while retaining the documentation index and architecture PNG/SVG assets. Video rendering is macOS-only local authoring tooling, not a cross-platform application requirement. Use `scripts/render-focused-videos.mjs` with a successful slow-action real UI recording to regenerate the two public videos.
