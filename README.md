<p align="center">
  <img src="logo.svg" alt="Agent Relay logo" width="80" height="80">
</p>

<h1 align="center">Agent Relay</h1>

<p align="center">Multi-user AI collaboration with shared conversations and team memory.</p>

[简体中文](README.zh-CN.md) · [Quick Start](docs/QUICKSTART.md) · [Usage Guide (Chinese)](docs/DEMO.md) · [Evidence](docs/EVIDENCE.md) · [Roadmap](docs/ROADMAP.md) · [Blog (Chinese)](https://blog.csdn.net/dare_kz/article/details/172501320)

A shared Agent conversation for teams: multiple members see the same messages and streamed replies, send according to their roles, and share one FIFO request queue with continuous context.

**Experimental Alpha source, not production-ready.** Single-host, trusted-team use only. The UI is Chinese; installation and contributor documentation are available in English.

![Team members sharing one real Agent conversation, shown in a two-account acceptance test](docs/media/shared-chat.png)

## Watch The Workflow

**Collaborative work, about 72 seconds:** multi-user collaboration through shared messages, per-author FIFO and continuous context. Recorded with two independently logged-in accounts.

https://github.com/user-attachments/assets/cc674691-e31b-4132-ac67-5dab152d8105

[Download collaborative work MP4](docs/media/collaboration.zh-CN.mp4)

**Team memory, about99 seconds:** Member draft, admin review and real-model recall in a fresh Topic.

https://github.com/user-attachments/assets/d46a7596-eb20-4fa4-a20d-1afc46056053

[Download team memory MP4](docs/media/team-memory.zh-CN.mp4)

Both videos have Chinese captions/narration, slower actions and independent two-browser views. The GitHub attachment URLs above are provided for inline playback; repository MP4 links remain available for download. [Media provenance](docs/media/README.md) · [Published blog (Chinese)](https://blog.csdn.net/dare_kz/article/details/172501320) · [Article source](docs/blog/agent-relay-csdn.md)

> **Host execution boundary:** Normal mode executes agent CLIs and approved stdio MCP servers on the server host. There is no sandbox. Use trusted teams on a private network; do not expose this instance to untrusted users.

## Start Using Agent Relay

Requires Node.js >=22.15.1 and pnpm 10.29.3. From the project directory:

```bash
cp .env.example .env
pnpm install --frozen-lockfile
pnpm dev
```

`.env.example` is the single configuration template. Keep an existing `.env` rather than overwriting it. `pnpm dev/start` load root `.env`, with shell values taking precedence. App ports/origins/data paths belong here; model API keys and provider URLs belong to your chosen CLI, not an unimplemented unified API client. See [configuration](docs/CONFIGURATION.md).

Open http://localhost:5173, register your own account, create a Workspace, then create an Agent and Project to start a Topic. There are no default accounts or preloaded tasks. See [Quick Start](docs/QUICKSTART.md) for the complete account-first workflow. Real Runs require one installed and authenticated CLI on the API host: Codex, OpenCode, Claude Code or CodeBuddy. Set the Agent model to `default` to use the CLI default.

Members do not need to request or accept control before sending. Each Run is a separate CLI execution with bounded shared history, not a migrated native CLI session. Historical Handoff/Run interfaces remain compatible. Simulated Demo and login bypass are removed; data is preserved and test fixtures are isolated.

Container configuration is provided, but **container startup and volume persistence have not yet been verified** in this environment:

```bash
docker compose up --build agent-relay
# Normal mode: http://localhost:3011; no host CLI credentials mounted
```

## What Is Verified

| Area | Current state |
| --- | --- |
| Registration, sessions, tenancy, four roles | Local unit/API/UI acceptance passed |
| Run completion, artifact, stop and restart recovery | Local isolated fake-runtime acceptance passed |
| Handoff, cancellation, competition checks | Local API and two-user UI acceptance passed |
| Shared chat, per-author FIFO, context, cancellation/stop | Isolated two-browser acceptance passed; real OpenCode two-turn shared conversation passed |
| MCP discovery, request, admin approval, execution | stdio only; fake E2E and real filesystem MCP passed |
| Team memory | Search/filter, manual review, reply-to-draft and real OpenCode recall in a fresh Topic passed; no automatic publication or semantic search |
| Invitations, Agent editing and audit | Local acceptance passed |
| Six built-in Agent templates | Editable creation presets; real runtime execution |
| Real runtimes | OpenCode real two-visible-browser chat and memory recall passed; latest Codex shared-chat body timed out; Claude authentication failed; CodeBuddy not verified live |
| Deployment | Native static Web/API and backup recovery passed; Docker/TLS/remote CI pending |
| Topic completion/archive, discussion, notifications, costs | Not implemented |
| Plugin execution, replay, sandbox, multi-instance storage | Not implemented; new Plugin registration/binding disabled, old records preserved |

These are local verification results, not a production-readiness claim. Isolated core acceptance suites preserve reports and screenshots. See [EVIDENCE.md](docs/EVIDENCE.md) for dates, commands, environments and missing evidence.

## Architecture

Members sign in independently and share one Topic. The API authorizes each message, queues requests per Topic and builds bounded history plus reviewed team memory before starting a host CLI. State is persisted before clients are notified.

![Implemented architecture: authorized shared chat, per-Topic queue, context, host CLI and persisted state refresh](docs/media/architecture.png)

[Current architecture and sequence diagrams](docs/ARCHITECTURE.md) · [AgentScope integration assessment (Chinese; not implemented)](docs/AGENTSCOPE_EVALUATION.md)

### Shared Conversation Sequence

Each Topic runs one request at a time. The SSE stream carries change notifications; each browser then fetches authorized state. Each model turn is a separate CLI execution, with successful history supplied by the application.

![Shared conversation: submit, persist, execute and refresh authorized state](docs/media/shared-conversation-flow.png)

[View sequence SVG](docs/media/shared-conversation-flow.svg)

### Team Memory Review And Reuse

Members submit drafts; Owner/Admin approve or reject them. Only published memories matching the configured policy are selected for later requests. This is rule-based selection, not semantic retrieval.

![Team memory: draft, human review, policy selection and runtime input](docs/media/team-memory-flow.png)

[View memory workflow SVG](docs/media/team-memory-flow.svg)

The diagrams describe implemented behavior, not additional runtime acceptance. They do not imply a sandbox, an external database, multi-instance coordination or an implemented AgentScope worker.

## Develop

React + Vite + TypeScript in `apps/web`; Node's built-in HTTP server in `apps/server`; shared contracts in `packages/core`; CLI adapters in `adapters`. Single-process JSON storage and application FIFO, no external database/queue or local bridge service.

```bash
pnpm test
pnpm test:tooling
pnpm typecheck
pnpm build
pnpm build:server
pnpm exec playwright install chromium
pnpm verify:api
pnpm verify:ui
pnpm verify:conversation
pnpm verify:conversation-layout
pnpm verify:shared-memory
pnpm verify:multipage
pnpm verify:deployment
pnpm verify:publication
```

Real CLI/MCP verification is separate and may incur model/network costs. It is never silently substituted into the normal acceptance suites. See [CONTRIBUTING.md](CONTRIBUTING.md), [deployment](docs/DEPLOYMENT.md) and [security boundaries](docs/SECURITY.md).

See [TESTING.md](TESTING.md) for isolated and clean-install checks. [Publication preparation](docs/PUBLICATION.md) creates a local source package without private state/raw logs or historical internal/vendor documents. No remote repository or release has been configured yet; Docker, remote CI and independent review remain release gates.

## License

[MIT](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md); installed dependencies keep their own licenses, historical vendored documentation is excluded from the public source package.
