<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project Workflow & Quality Rules

- **Superpowers Discipline Across Phase Transitions**: When moving from audit/research/planning into logic bugfixes, new features, or refactors in this repo, explicitly invoke and follow `test-driven-development` (write failing test first → verify RED → minimal fix → verify GREEN) before editing production code, and `verification-before-completion` (fresh `npm test`, `npm run lint`, and `npm run build` evidence) before claiming done. Skip TDD only for pure styling/copy/config tweaks unless requested.
- **Release Versioning & Commit Hygiene**: Before committing feature or fix batches, bump semver in `package.json` and `package-lock.json` via `npm version patch|minor --no-git-tag-version` (keeps `HomeClient.tsx` version footer in sync), verify `npm test` and `npm run lint` pass with 0 failures, and use conventional commit messages referencing the bumped version (e.g., `fix(...): ... and bump v1.9.1`).
