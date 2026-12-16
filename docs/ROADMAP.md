# Roadmap

Updated 2026-12-15. Agent Relay is an experimental, single-host shared Agent chat for trusted teams. This is a capability roadmap, not a promise of production support.

## Available

- Registration/login, Workspace membership and four roles.
- Shared Topic messages, direct Member sends, per-author FIFO and bounded completed conversation context.
- Author/Admin stop, own queued cancellation and explicit resume after stopping.
- Reviewed shared memory, search/status/scope filters and reply-to-draft action.
- Separate resource and team management pages, invitations, Agent editing and audit.
- CLI adapters and manually approved stdio MCP calls.
- Single-process state lock, native backup/restore and interrupted Run recovery.

Real OpenCode two-browser chat and fresh-Topic memory recall have passed locally. Codex has historical sequential success but its latest shared-chat attempt returned no body within the verification bound. Claude authentication failed in the tested environment; CodeBuddy live execution remains unverified. See [evidence](EVIDENCE.md).

## Before An Alpha Release

Publishing source is separate from creating a supported release. The existing release gate still requires:

- Actual Docker build/start/restart and persistent-volume verification, not just Compose validation.
- A successful run of the verification workflow in the chosen GitHub repository, including failure evidence.
- A newcomer installation/usability check and a private vulnerability reporting channel.
- A final independent code review. Local self-review is not a substitute.

Local dependency audit, source selection and clean installation are tracked in [publication checklist](PUBLICATION.md). Source is published at [darelikz/Agent-Relay](https://github.com/darelikz/Agent-Relay); that does not establish a supported release or remote verification evidence.

## Next Development

1. Complete queue reliability/concurrency and abrupt-recovery testing.
2. Add presence and typing preview without exposing or overwriting local drafts.
3. Add shared files with upload/download/model-consumption boundaries.
4. Add Topic completion/archive and export.
5. Add memory revision/retraction and retention policy.
6. Continue extracting the large UI/HTTP entry points into owning modules.

## Production Gate

TLS/SSE proxy deployment, sandbox/tool authorization, authentication operations, data retention and performance, monitoring, rollback and operational ownership remain required. No untrusted public hosting or multi-instance storage is promised.

The authoritative test commands and results live in [testing](../TESTING.md) and [evidence](EVIDENCE.md); test counts are not frozen in this roadmap.
