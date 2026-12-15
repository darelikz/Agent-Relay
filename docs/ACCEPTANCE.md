# Acceptance Scope

Agent Relay is an experimental single-host application, not a production-certified platform. Current evidence is summarized in [EVIDENCE.md](EVIDENCE.md); commands are in [TESTING.md](../TESTING.md).

## Core Workflow

1. A/B independently register and log in.
2. A creates a Workspace, Agent, Project and Topic; invites/adds B as Member.
3. Both enter the same Topic and see the same authored messages and assistant replies.
4. A/B send directly, without Handoff; busy requests share one author-attributed queue.
5. A subsequent request receives prior completed conversation context.
6. B proposes a memory, A reviews/publishes it, and both see the shared record.
7. A fresh Topic can use published memory matching the Agent memory policy.

OpenCode has passed this real-model workflow in two visible, independently authenticated browser processes. Fixed CLI fixtures only prove application behavior, never real-model capability. Latest Codex shared-chat execution did not return body text within the test bound; not passed.

## Application Regression

- Viewer/cross-Workspace writes denied; revoked membership rechecked before queued execution.
- Retry deduplication, conflicting content rejected, own cancellation, author/Admin stop and explicit resume.
- Page bounds and composer visibility at desktop/mobile sizes; drafts retained on failure and page switches.
- Memory search/status/scope filters, author/reviewer metadata, modal focus/Escape and Viewer read-only.
- Resource/member pages have separate addresses, browser history and retained drafts.
- Invitations/revocation, MCP discovery/request/approval/execute, legacy Handoff and memory publication.
- Native/bundled static server, state lock, backup/restore and interrupted process recovery.

Isolated regressions create and stop their own services and never intentionally write development state. Real UI acceptance instead explicitly uses the active instance and adds synthetic accounts/a separate team; run it sequentially with tests that assert development state is unchanged.

## Evidence Handling

Raw reports, cookies, state files, CLI logs and temporary fixtures stay in ignored `.acceptances/`. Only selected synthetic screenshots and recording are published in [media](media/README.md). Never publish real accounts, invitations, keys or client data. Two ordinary tabs sharing a Cookie are not two-user evidence.

## Not Accepted Yet

Docker startup/volumes, remote GitHub CI, TLS deployment, full queue stress/recovery matrix and independent review remain incomplete. Presence, shared files, memory revision/retraction and multi-instance storage are not implemented. See [roadmap](ROADMAP.md); local test success does not close these release/production gates.
