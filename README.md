<p align="center">
  <img src="logo.svg" alt="Agent Relay logo" width="104" height="104">
</p>

<h1 align="center">Agent Relay</h1>

<p align="center">Multi-user AI collaboration with shared conversations and reviewed team memory.</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-22a06b?style=flat-square" alt="MIT license"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/Node.js-%3E%3D22.15.1-339933?style=flat-square" alt="Node.js 22.15.1 or newer"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/pnpm-10.29.3-f69220?style=flat-square" alt="pnpm 10.29.3"></a>
  <a href="docs/ROADMAP.md"><img src="https://img.shields.io/badge/status-experimental_alpha-d9534f?style=flat-square" alt="Experimental Alpha"></a>
</p>

<p align="center">
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="docs/README.md">Documentation</a> ·
  <a href="docs/QUICKSTART.md">Quick Start</a> ·
  <a href="docs/ARCHITECTURE.md">Architecture</a> ·
  <a href="https://blog.csdn.net/dare_kz/article/details/172501320">CSDN Blog</a>
</p>

Team members sign in with their own accounts, open the same Topic, see one shared conversation and continue each other's questions. Agent Relay records every message's author, runs requests in FIFO order and supplies completed history plus reviewed team memory to a real Agent CLI.

> [!WARNING]
> Experimental Alpha for trusted teams on a single host. Agent CLIs and approved stdio MCP servers execute on the API host without a sandbox and share its credentials. Do not expose this instance to untrusted public users. The UI is currently Chinese.

![Team members sharing a real Agent conversation, shown with two independent accounts](docs/media/shared-chat.png)

[Features](#features) · [Quick Start](#quick-start) · [Architecture](#architecture) · [Runtime Integrations](#runtime-integrations) · [Videos](#videos) · [Documentation](#documentation) · [Development](#development) · [Verification](#verification)

## Features

| Capability | Current behavior |
| --- | --- |
| Shared conversations | Multiple members use one Topic; each message retains its author |
| Request queue | One active request per Topic; own queued cancellation, author/admin stop and explicit resume |
| Continuous context | Bounded successful history is assembled for each independent CLI execution |
| Team memory | Member drafts, Owner/Admin review, search/filter and policy-scoped published-memory injection |
| Team access | Workspace membership, invitations and Owner/Admin/Member/Viewer roles; Viewer is read-only |
| Agent configuration | Editable profiles, model selection, six creation presets and Skill/MCP bindings |
| Tool approval | stdio MCP discovery, manual request, admin approval, execution and result recording |
| Focused workspace | Chat composer stays in view; resources and team management have separate pages |

There are no default accounts, preloaded tasks or simulated model replies. Shared files, presence, semantic memory search, Topic archival, sandboxing and multi-instance storage are not implemented. Historical Run/Handoff interfaces remain compatible, but shared chat does not require taking control first.

## Quick Start

Requires Node.js >=22.15.1 and pnpm 10.29.3:

```bash
git clone https://github.com/darelikz/Agent-Relay.git
cd Agent-Relay
cp .env.example .env
pnpm install --frozen-lockfile
pnpm dev
```

Skip the copy step when `.env` already exists. `.env.example` is the only template; startup loads root `.env`, with shell environment variables taking precedence.

Open [http://localhost:5173](http://localhost:5173), register your own account and create a Workspace. Create an Agent profile, Project and Topic, then choose an installed and authenticated Runtime to send a message. Invite other members or add their registered accounts to the Workspace; each member needs an independent browser session.

Registration and team setup do not require model credentials. Real replies require a working CLI on the API host. Model API keys, provider URLs and authentication belong to that CLI; Agent Relay has no unified provider `API_KEY`. Use model `default` to inherit the CLI default.

[Account-first guide](docs/QUICKSTART.md) · [Configuration](docs/CONFIGURATION.md) · [Full collaboration guide](docs/DEMO.md)

For native built deployment, build the Web app and serve it with the API:

```bash
pnpm build
AGENT_RELAY_ALLOWED_ORIGINS=http://127.0.0.1:3011 pnpm start
```

Open [http://127.0.0.1:3011](http://127.0.0.1:3011). Docker configuration is included, but image startup and persistent-volume recovery have not been verified. See [deployment and backups](docs/DEPLOYMENT.md).

## Architecture

```text
Independent member sessions -> Authorized API -> Per-Topic FIFO
  -> Successful history + Agent configuration + Reviewed memory
  -> Runtime Adapter -> Host CLI -> Persisted state
  -> Workspace SSE notification -> Authorized browser refresh
```

![Implemented architecture: shared workbench, authorization, queue, context, CLI and state refresh](docs/media/architecture.png)

[Architecture details](docs/ARCHITECTURE.md) · [Overview SVG](docs/media/architecture.svg)

### Shared Conversation Sequence

Each Topic runs one request at a time. SSE carries change notifications, not message bodies; each browser then reads authorized state. Each turn starts a separate CLI execution with bounded successful history supplied by the application.

![Shared request submission, persistence, CLI execution and authorized refresh](docs/media/shared-conversation-flow.png)

[Sequence SVG](docs/media/shared-conversation-flow.svg)

### Team Memory Workflow

Members submit drafts; Owner/Admin approve or reject them. Only published memories matching the Agent policy are selected for later requests. This is rule-based selection, not semantic retrieval.

![Team memory draft, human review, policy selection and runtime input](docs/media/team-memory-flow.png)

[Memory workflow SVG](docs/media/team-memory-flow.svg)

All three diagrams are stored independently in `docs/media`. They describe implemented behavior, not additional runtime acceptance. There is no external database, durable external queue or independent Local Bridge service.

## Runtime Integrations

| Runtime | Host command | Live verification |
| --- | --- | --- |
| OpenCode | `opencode` | Real two-browser shared chat and memory recall in a fresh Topic passed locally |
| Codex | `codex` | Historical sequential success; latest shared-chat attempt timed out without body output |
| Claude Code | `claude` | Adapter present; authentication failed in the tested environment |
| CodeBuddy | `codebuddy` | Adapter present; real-model execution not yet verified |

Configure one Runtime first; all four are not required. An installed CLI or version probe does not establish working authentication or model access. [Runtime details](docs/RUNTIME.md) · [Evidence](docs/EVIDENCE.md)

AgentScope is an optional integration proposal, not an implemented Runtime. The assessment recommends keeping the collaboration layer and experimenting behind the Adapter contract: [AgentScope assessment](docs/AGENTSCOPE_EVALUATION.md).

## Videos

**Collaborative work, about 72 seconds.** Two independently logged-in accounts demonstrate shared messages, per-author FIFO and continuous context.

https://github.com/user-attachments/assets/cc674691-e31b-4132-ac67-5dab152d8105

[Download collaborative work MP4](docs/media/collaboration.zh-CN.mp4)

**Team memory, about 99 seconds.** Member draft, admin review and real-model recall in a fresh Topic.

https://github.com/user-attachments/assets/d46a7596-eb20-4fa4-a20d-1afc46056053

[Download team memory MP4](docs/media/team-memory.zh-CN.mp4)

Both videos include Chinese captions and narration. They were edited for readable pacing; their duration does not represent model latency. The two-account test is not a product participant limit or evidence of larger-team capacity. [Media provenance](docs/media/README.md) · [Published development blog](https://blog.csdn.net/dare_kz/article/details/172501320)

## Documentation

[Documentation index with all three diagrams](docs/README.md)

| Guide | Scope |
| --- | --- |
| [Quick Start](docs/QUICKSTART.md) / [Configuration](docs/CONFIGURATION.md) | Install, register, configure a CLI and collaborate |
| [Architecture](docs/ARCHITECTURE.md) | Components, request sequence, memory workflow and boundaries |
| [Deployment](docs/DEPLOYMENT.md) / [Persistence](docs/PERSISTENCE.md) | Native startup, JSON storage, backups and recovery |
| [Realtime](docs/REALTIME.md) / [MCP tools](docs/MCP_TOOL_CALL.md) | Authorized state refresh and approved stdio tool execution |
| [Evidence](docs/EVIDENCE.md) / [Testing](TESTING.md) | Local results, failures, fixtures and reproducible checks |
| [Roadmap](docs/ROADMAP.md) / [Publication](docs/PUBLICATION.md) | Next work and source/release gates |

The blog is maintained on CSDN; the repository keeps its link, not duplicate article drafts or layout HTML.

## Development

| Location | Responsibility |
| --- | --- |
| `apps/web` | React/Vite/TypeScript workspace UI |
| `apps/server` | Node HTTP API, authorization, conversation queue and state |
| `packages/core` | Shared types, templates and Runtime contract |
| `packages/runtime-shell` | Bounded CLI process lifecycle |
| `adapters` | CLI command and output adapters |
| `scripts` | Development, builds, backup and isolated verification |

```bash
pnpm test
pnpm test:tooling
pnpm typecheck
pnpm build
pnpm build:server
pnpm verify:publication
```

For browser acceptance, install Chromium with `pnpm exec playwright install chromium` and run the relevant suites in [TESTING.md](TESTING.md). Real CLI/MCP checks are opt-in and may incur model/network costs.

## Verification

Local unit/API/UI checks cover registration, roles, tenancy, request lifecycle, invitations, approved MCP tools and reviewed memory. Real OpenCode testing covers two independent browsers and fresh-Topic memory recall. Three or more concurrent members, sustained load, Docker persistence, TLS deployment and remote CI evidence remain pending.

These are local results, not production certification. [Verification evidence](docs/EVIDENCE.md) records success, failure and missing coverage. Source publication does not create a supported release.

## Contributing And Security

Bug fixes, tests, focused features and documentation are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md), keep changes scoped and preserve the verification gates. Use [GitHub Issues](https://github.com/darelikz/Agent-Relay/issues) for non-sensitive reports; do not attach credentials, private state or raw recordings. Follow [SECURITY.md](SECURITY.md) for vulnerability reporting and [runtime security boundaries](docs/SECURITY.md).

## License

[MIT](LICENSE). Dependencies retain their own licenses; see [third-party notices](THIRD_PARTY_NOTICES.md).
