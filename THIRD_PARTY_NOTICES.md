# Third-Party Notices

Agent Relay's own source is licensed under MIT; see LICENSE. Installed npm dependencies are separate works and retain their own license terms. pnpm-lock.yaml records exact versions; dependency licenses must be preserved when redistributing their source or bundled output.

## Principal Dependencies

| Package | Role | License family (verify the installed package license on redistribution) |
| --- | --- | --- |
| React/react-dom | UI runtime | MIT |
| Vite and React plugin | Development/build | MIT |
| TypeScript | Type checking | Apache-2.0 |
| Lucide React | Icons | ISC |
| react-markdown | Markdown renderer | MIT |
| Playwright | Browser acceptance | Apache-2.0 |
| Model Context Protocol SDK/filesystem server | Test stdio tooling | MIT |

This table is not a license inventory for every transitive dependency. The selected source tarball distributes manifests/lockfile, not node_modules or build outputs.

## Historical Local Assets Not Distributed

The local `docs/code-map/` contains a historical vendored Mermaid11.17.2 bundle with its own bundled notices, including DOMPurify, Lodash and Cytoscape. The public source selection excludes the entire historical code-map directory, internal plans, competitor documents and old simulated assets. The top-level MIT license does not relicense those assets. They remain locally preserved; redistribution would require a separate complete license audit.

## Public Media

The selected screenshots/recording in `docs/media/` show this project's real UI and synthetic test inputs/replies. They contain no client material or real user credentials. Narration is locally synthesized Mandarin using an installed macOS voice, not a cloned speaker or a redistributed voice model. The images and recording illustrate application behavior, not a third-party runtime's endorsement or a guaranteed model answer. The project logo asset is included as provided by the maintainer; confirm trademark/ownership before release.
