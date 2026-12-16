# Public Walkthrough Media

These assets were selected from the real two-visible-browser acceptance on 2026-12-15. All names/emails, project text and memory tokens are synthetic test material. No login password, invitation token, cookie, CLI credential or client data is included. They do not provide default accounts or a hosted demo.

The additional [blog cover](agent-relay-cover.png) is an ImageGen-produced title composition referencing the real shared-chat screenshot. It is not an original acceptance frame; use the original screenshots and acceptance records for UI text or behavioral evidence. Its headline describes team collaboration; the pictured two-account test does not establish a participant limit or verify larger concurrent teams.

The updated blog uses [the project logo PNG](agent-relay-logo.png) as its cover. This is a raster rendering of the existing root `logo.svg`, not an AI-generated redesign. The older title cover is retained but is not the current cover choice.

## Architecture Assets

Added on 2026-12-16 from source at commit `577e67ecde601a557fa5e2ee1bd3e3fc3aa3b519`:

- [Implemented architecture PNG](architecture.png) / [SVG](architecture.svg).
- [Shared conversation sequence PNG](shared-conversation-flow.png) / [SVG](shared-conversation-flow.svg).
- [Team memory review and reuse PNG](team-memory-flow.png) / [SVG](team-memory-flow.svg).

These are source-based diagrams, not runtime screenshots or new acceptance evidence. Sequence height does not represent measured duration. Canonical exports omit viewer controls and local source links. See [architecture](../ARCHITECTURE.md); the optional AgentScope worker described in [the assessment](../AGENTSCOPE_EVALUATION.md) is not implemented.

## Walkthrough Evidence

- [Shared chat](shared-chat.png): two independent browser processes, separate incognito contexts, same Topic and real OpenCode replies.
- [Shared memory](shared-memory.png): Member submission, Owner review, identical published memory on both sides.
- [Collaborative work](collaboration.zh-CN.mp4): about72 seconds, four chapters, direct shared chat/FIFO/context.
- [Team memory](team-memory.zh-CN.mp4): about99 seconds, four chapters, proposal/review/fresh-Topic recall.
- [Chat subtitles](collaboration.zh-CN.srt) and [memory subtitles](team-memory.zh-CN.srt).

The new slower source recording on2026-12-15 passed three real OpenCode requests, including memory recall in a fresh Topic without repeating the memory token in the question. It used650ms action delays and3.5s page holds. Sources were aligned by recording start time, played at half speed, and held for at least18 seconds per chapter. Do not infer actual latency from the edited video. No fabricated responses; captions occupy a separate bottom band. The previous mixed walkthrough stays locally preserved but is excluded from the current public source package.

Raw recordings/state/logs remain private in ignored `.acceptances/`, not this directory. Some text and CLI version numbers depend on the tested host and are not guaranteed on another installation. The videos' synthetic system voice is not a cloned person or a redistributed voice model. Public frames and subtitles contain only test names, test email domains, temporary tokens and this application UI, not client data or private CLI settings.
