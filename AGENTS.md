# AGENTS.md

## Language

- Write all deliverables in English: commit messages, PR and issue text, review comments, code comments and JSDoc, and documentation (including this file and `README.md`).
- Exceptions: end-user-facing text, quotations, technical identifiers, external source text and generated files stay as they are. Error messages are in English.
- Insert a half-width space between Japanese text and alphanumeric characters when Japanese text is unavoidable.

## Overview

A Fastify web server that picks a random image from `photos/`, resizes and compresses it with `sharp` into `cache/`, and serves it. It is mainly used by photo frames in VRChat worlds. See `README.md` for endpoints and environment variables.

## Development commands

Use pnpm (enforced by `preinstall`). The Node.js version is in `.node-version`.

```bash
pnpm install
pnpm dev          # tsx watch ./src/main.ts (tsx is a devDependency, development only)
pnpm start        # node dist/main.js (run pnpm build first)
pnpm build        # tsc -p tsconfig.build.json: emits only runtime .js (no tests, declarations or source maps) to dist/
pnpm test         # vitest run
pnpm lint         # prettier --check, eslint, tsc
pnpm fix          # prettier --write, eslint --fix
docker compose up --build
```

## Architecture

- `src/main.ts`: entry point. Validates environment variables, initializes and watches `PhotoCache`, creates `PhotoSelector`, starts the Fastify server.
- `src/server.ts`: `buildApp`, which builds the Fastify app (CORS, rate limit, routers).
- `src/environments.ts`: the `ENV` object and the strict integer parsers (`parseRescanIntervalSec`, `parseMaxEdgePx`, `parseJpegQuality`, `parseApiPort`, `parseDedupeWindowSec`).
- `src/shutdown.ts`: `createShutdownHandler`, the SIGTERM/SIGINT handler (closes the server, then `PhotoCache`, then exits; forces exit code 1 after a timeout).
- `src/photo-cache/manifest.ts`: pure functions diffing a `photos/` scan against `cache/manifest.json`.
- `src/photo-cache/process.ts`: resize and compression with `sharp`.
- `src/photo-cache/index.ts`: `PhotoCache`. Builds the cache, watches `photos/` and `cache/` with `chokidar`, and rescans `photos/` periodically (`rescanIntervalMs`) for network mounts where watch events never arrive. Startup and periodic reconciliation also regenerate cache files that are missing from `cache/`.
- `src/photo-selector.ts`: `PhotoSelector`. Random pick that avoids recently served photos per client IP.
- `src/photo-orientation.ts`: `getPhotoOrientation` (`portrait` / `landscape` / `square`).
- `src/deterministic-selector.ts`: `getBucketIndex` / `pickDeterministic` for time-bucketed deterministic selection.
- `src/endpoints/`: `BaseRouter` (`index.ts`), `RootRouter` (`/`, `/health`), `OrientationRouter` (`/portrait`, `/landscape` and the `:photoframeId` variants), `PhotosRouter` (`/photos`, `/photos/:id`), and shared response helpers in `photo-response.ts`.
- `Dockerfile` / `entrypoint.sh` / `tsconfig.build.json`: the multi-stage image (pnpm / base / prod-deps / builder / runner) compiles TypeScript in the builder stage, and the runner runs `/app/entrypoint.sh`, which does `exec node dist/main.js` with production dependencies only.

## Conventions

- Add endpoints by extending `BaseRouter`.
- Routers depend on `PhotoCache` through the `PhotoCacheReader` interface (`src/endpoints/root.ts`) so tests can pass a fake.
- Read environment variables only through the `ENV` object in `src/environments.ts`.
- Keep the pnpm version in the Dockerfile `FROM ghcr.io/pnpm/pnpm:<version>-alpine` equal to `packageManager` in `package.json` (enforced by `src/dockerfile-pnpm.test.ts`; bump both together). The runner start path must never use pnpm or tsx.
- Commits follow Conventional Commits; branches follow Conventional Branch (`feat/`, `fix/`, ...).
- Do not add commits to Renovate-created PRs.
- Document exported functions, interfaces and classes with JSDoc.
- Do not use `skipLibCheck` in TypeScript.
- When commands, environment variables or architecture change, update this file and `README.md`.

## Safety and security rules

- Never expose `photos/` over HTTP. Serve only generated files from `cache/`.
- `OUTPUT_FORMAT` supports only `jpeg`. Any other value must stop startup with an error, not be silently ignored.
- `BUCKET_WIDTH_SEC` (default `180`) must be a positive integer that divides `86400`. Otherwise stop startup with an error. The Unity client assumes bucket boundaries fall at the same wall-clock instants every day.
- `RESCAN_INTERVAL_SEC` (default `300`) must be an integer from `0` to `2147483` in plain decimal notation (no sign, leading zeros or fraction); `0` disables periodic rescans. Otherwise stop startup with an error. Validation lives in `parseRescanIntervalSec` (`src/environments.ts`) and is called from `src/main.ts`.
- `MAX_EDGE_PX` (1 to 65535), `JPEG_QUALITY` (1 to 100), `API_PORT` (1 to 65535) and `DEDUPE_WINDOW_SEC` (0 to 9007199254740) must be integers in plain decimal notation, validated in `src/environments.ts` and called from `src/main.ts`. Otherwise stop startup with an error naming the variable.
- `GET /health` returns `503` while `PhotoCache` is not ready or holds no photos, and the `Dockerfile` `HEALTHCHECK` relies on it. Keep the JSON body unchanged.
- Random endpoints (`/`, `/portrait`, `/landscape`) must stay `Cache-Control: no-store`. Deterministic endpoints may be cached only until the end of the current bucket.
- Do not hard-code secrets such as API keys or passwords; read them via `ENV`. Never commit files containing secrets.
- `photos/`, `cache/` and `data/` are gitignored. Never commit real photos or generated cache files.

## CI and release security

- `.github/workflows/docker.yml` builds fork PRs through `pull_request_target`, and the `approval-gate` job gates them behind the `fork-pr-build` environment.
- The environment exists with `book000` (user id 8929706) as the required reviewer, `prevent_self_review: false` (the single reviewer must not be locked out of approving a fork PR they opened), no wait timer and no deployment branch policy.
- Verify the protection with the read-only command below. It must print `true`; a 404 or `false` means the gate is unprotected, because GitHub auto-creates a missing environment without protection rules when a job references it.

  ```bash
  gh api repos/tomacheese/random-photo-server/environments/fork-pr-build --jq '[.protection_rules[] | select(.type == "required_reviewers") | .reviewers[].reviewer.login] | contains(["book000"])'
  ```

- If the environment is missing, recreate it before any fork PR is built. This is for recovery only and is run by a repository admin; a PUT overwrites the environment's settings, and this environment has no others.

  ```bash
  gh api -X PUT repos/tomacheese/random-photo-server/environments/fork-pr-build --input - <<'EOF'
  {
    "reviewers": [{ "type": "User", "id": 8929706 }],
    "prevent_self_review": false
  }
  EOF
  ```

- Do not remove the `environment` gate or change `allow-unsafe-pr-checkout` without keeping an equivalent manual approval.

## Testing

- Unit tests use Vitest and live next to the sources (`src/**/*.test.ts`).
- Real `chokidar` filesystem events are not covered by automated tests; verify them manually with `docker compose up`.
- Verify changes with `pnpm lint` and `pnpm test`, plus a manual check with `docker compose up` when needed.
