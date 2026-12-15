# Security Policy

## Supported Scope

This checkout is development version 0.1.0, not a published or production-supported release. Security fixes target the current development version. No response-time or long-term support commitment has been established.

Normal mode executes agent CLIs and stdio MCP processes on the server host without a sandbox. Restrict access to trusted teams on a private network. Simulated Demo and login bypass have been removed. Legacy demo environment flags cannot enable automatic membership or bypass authentication.

## Report a Vulnerability

No public repository or security email is configured yet. Until a private reporting channel exists, do not publish exploit details or secrets in public issue templates. Contact the maintainer through an already established private channel. When a GitHub repository is configured, use its private vulnerability reporting feature if enabled.

Before an actual release the maintainer must enable private vulnerability reporting or specify a private security contact. Do not publish a release claiming a reporting channel exists until it is configured. Publication tooling checks selected source files for common credential patterns and excludes runtime data; this is not a complete security audit.

Include the affected version, minimal reproduction using synthetic data, permission/tenant impact and proposed mitigation. Do not include real passwords, session tokens, CLI credentials or private team state. See [technical security boundaries](docs/SECURITY.md) for implemented protections and outstanding limitations.
