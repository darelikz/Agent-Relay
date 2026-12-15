# Public Source And Alpha Release

Updated2026-12-15. The local source package can be prepared separately from publishing a GitHub repository or creating a release. No remote, Git repository, tag or release is configured yet.

## Source Preparation

```bash
pnpm verify:publication
pnpm prepare:github
```

The second command creates `.release/<timestamp>/Agent-Relay/`, a source tarball and manifest. Use this selected directory when preparing a repository. Original local data/history remain on disk. It excludes:

- `.data`, `.acceptances`, environment credentials, private keys and caches/build outputs.
- Internal task/recovery/competitor documents and historical code maps.
- Vendored historical Mermaid and old simulated screenshots; they are not relicensed as project MIT code.
- The unmaintained npm lockfile; pnpm is the sole package manager.

Selected media in [media](media/README.md) use synthetic local test material only. No public demo accounts or hosted service are supplied. The package is checked for common credential patterns and relative Markdown links; also manually inspect its manifest before publishing. This is not exhaustive leakage detection.

## Current Local Checks

Dependency changes, clean installation, tests/types/builds and integration results are recorded in [evidence](EVIDENCE.md). Remote CI or Docker cannot be inferred from local configuration. The current release gates remain:

Local preparation completed on2026-12-15: pinned Vite6.4.6, official audit0, workspace66/tooling6 tests, builds, isolated application suites, selected-source empty-store installation and native recovery passed. Public source has179 files with synthetic walkthrough assets, no runtime state/raw reports or historical vendor. An independent review could not be dispatched with the available tool; only local self-review is recorded.

- [ ] Actual GitHub workflow success on the chosen repository.
- [ ] Docker build/start/restart and volume persistence.
- [ ] Independent final code review.
- [ ] Newcomer usability check and private vulnerability reporting channel.

Keep the README labelled experimental, single-host and trusted-team-only. Do not promise production support, sandboxing, per-user CLI credentials, files or presence.

## License

Project source is MIT under [LICENSE](../LICENSE); install dependencies keep their own licenses. [Third-party notices](../THIRD_PARTY_NOTICES.md) explains public package exclusions and selected media. Do not publish an archive containing historical vendored code without separately preserving its applicable license notices.

When a repository is chosen, enable private vulnerability reporting and update the security policy/links. Creating the repository, pushing, tagging or publishing needs an explicit maintainer request.
