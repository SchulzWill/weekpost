# Changelog

Every release of weekpost is listed here, newest first. Each one has two parts: **You need to do** (steps your project needs before or after you update) and **Improvements** (everything else). Versions are `0.x` until the contract settles; a migration in a `0.x` release only adds, so the previous Worker keeps running between the migration and the deploy.

How a release is cut: see [Releasing](docs/releasing.md).

## Unreleased

### You need to do

(none yet)

### Improvements

(none yet)

## 0.2.1 - 2026-12-13

### You need to do

- If you use npm 12 or later: `package.json` must approve the `ffmpeg-static` install script (`"allowScripts": {"ffmpeg-static": true}`), or npm does not download ffmpeg and Reels fail. `npx weekpost upgrade --apply` adds it; or run `npm pkg set allowScripts.ffmpeg-static=true --json && npm rebuild ffmpeg-static`. Commit `package.json`, so CI gets ffmpeg too. With npm 11 or older, nothing breaks, but adding it now is harmless.
- Run migration `0008_ai_disclosure.sql` (`npx weekpost upgrade --apply` runs it first; or `npx weekpost setup --apply --only=db.migrate`) before your next `enqueue` (the step that runs when you merge), which writes the new column. Without it, the enqueue on your next merge fails. It only adds a column, so the previous Worker and CLI keep running. Posts already queued go out without the AI label until their week is enqueued again (merge a change to that week, or run the `weekpost-enqueue` workflow by hand with the week's pull request number while its preview exists, 30 days); see [AI label](docs/operate.md#ai-label).

### Improvements

- `weekpost init` adds `"allowScripts": {"ffmpeg-static": true}` to `package.json` (name only, so it keeps matching when ffmpeg-static moves to a new version) and says what to run if the install already skipped the ffmpeg download.
- `weekpost upgrade --plan` lists that entry on a `merge` line for `package.json` when it is missing, and `--apply` adds it. It leaves `"ffmpeg-static": false` alone and warns.
- `weekpost doctor` has two new checks: `ffmpeg` fails when the binary is missing, with the command that fixes it; `npm.allow-scripts` warns when `package.json` does not approve the script, so a clean install (a new clone, CI) would get no ffmpeg.
- `weekpost generate` stops before it pays for any image when the week has a Reel and ffmpeg is missing, and says how to fix it. Rendering a Reel without ffmpeg now gives that same message instead of a `spawn ENOENT` error.
- The setup guides add `npm pkg set allowScripts.ffmpeg-static=true --json` before `npm i -D weekpost`. esbuild and fsevents, which npm may also list, work without their install scripts.
- AI label on Instagram: posts with AI-generated media (an image from an `image_prompt`, or a Reel published with AI narration) are now published with Meta's `is_ai_generated` flag, so Instagram can label them. On a carousel it goes on the carousel only, never on its slides. It is on by default; `media.aiDisclosure: false` in the config turns it off, and disclosure is then your responsibility. The "Illustrative images." caption line is unchanged. See [AI label](docs/operate.md#ai-label).

## 0.2.0 - 2026-12-12

### You need to do

- Run migration `0007_stories.sql` (`npx weekpost upgrade --apply` runs it first; or `npx weekpost setup --apply --only=db.migrate`). It only adds columns, triggers and functions, so you can run it while the previous Worker and CLI are live. Stories queued by the previous version are still queued as `manual`.
- `0007` can run before or after the deploy. Deploy the new Worker before you set any Story to `auto` or set `stories.fallbackAfterMinutes`. An older Worker cannot post Stories and fails each one after 3 attempts.

### Improvements

- Automatic Stories: a Story set to `auto` (`story.publish` in `posts.yaml`, or `stories.publish` in the config) is posted by the Worker at its time, with no caption and no link sticker (the image shows your CTA). `manual` stays the default. Stories that weekpost posts (`auto`, or at the fallback time) count toward the account's publishing limit. See [Stories](docs/operate.md#stories).
- Fallback for manual Stories: with `stories.fallbackAfterMinutes` set (15–1380), a manual Story not resolved by publish time + `fallbackAfterMinutes` is posted by the Worker with the CTA image, no caption and no link sticker. Off by default (`null`).
- New `weekpost stories --remind`: lists the manual Stories due in the next hour, plus any from the last 24 hours that are still unresolved (so a late or skipped run loses nothing). With `--issue` (meant for CI) it opens one GitHub issue per Story, label `story`, with the local time, the link for the sticker and the commands to get the files (`weekpost package`) and to record the result (`weekpost resolve <post-id> --account=<id> --published`, add `=<link>` if you have it, or `--not-published`). It closes the issue once the Story is recorded as published or canceled; it leaves it open while the row is `publishing`, `failed`, or a manual Story scheduled again, for you to decide. This only reminds you. weekpost posts a manual Story only at its fallback time (see the previous item).
- New workflow `weekpost-stories.yml` runs that command every hour (and on demand), from `main`, in the `weekpost` environment, with `issues: write` and the same secrets as `weekpost-metrics.yml`. New projects get it from `init`; **existing projects get it from `npx weekpost upgrade --apply`** (which also adds it to the lock). `setup` now also creates the `story` label (`npx weekpost setup --apply --only=github.label`), and `doctor` expects it. The Claude Code template denies `stories --issue` and the Codex rules forbid it, so only CI runs it; `upgrade --apply` brings those rule files up to date.
- The weekly `metrics` report now lists each manual Story whose time passed without a `resolve`, with the commands to close it. A late Story is no longer reported as a stopped queue.
- `weekpost resolve` now closes a manual Story (one you post by hand): `--published` after you post it (link optional), `--not-published` to cancel it.
- The queue now records whether each post is published automatically or by hand (`publish_mode`: `auto` or `manual`), and for a hand-posted Story, the time after which weekpost publishes it itself.
- Changing a Story's `story.publish` updates its queued row while it is `scheduled` or `manual`; run `generate` again first. The enqueue refuses a week generated with another `stories.fallbackAfterMinutes`: run `generate` again. A Story whose fallback time has passed is skipped unless `--allow-past` (`restore` too).
- When a manual Story's fallback falls after midnight, the package, `time.txt` and the preview now say "(next day)".
- New [Upgrading](docs/upgrading.md) guide and a README section: the order of the commands, what `upgrade --apply` does to the database, the files and the Worker, `--print`, and the pending-deploy notice.
- `weekpost doctor` warns when the `gh` login has no `workflow` scope (needed to push `.github/workflows/`, which an upgrade does) and prints `gh auth refresh -s workflow`.
- `weekpost upgrade --apply` carries out what `--plan` shows, at a terminal: it updates the database, then your files (asking before it replaces one you edited), then the lock, and offers to deploy the Worker. The template denies it to Claude Code and Codex, like `setup --apply`; `upgrade --apply` brings those rule files up to date itself (it asks first if you edited them).

## 0.1.1 - 2026-11-13

### You need to do

(none yet)

### Improvements

- The npm package no longer ships test files and test fixtures, so it is smaller.
- The install docs and `weekpost init` now point to `npm i -D weekpost` instead of a release tarball.
- `bin` in `package.json` uses the form npm normalizes to (`bin/weekpost.js`).

## 0.1.0 - 2026-11-05

### You need to do

- Run migration `0005_metrics.sql` (`npx weekpost setup --apply --only=db.migrate`). It only adds a table, so the previous Worker keeps running.
- Run migration `0006_token_login.sql` too (same command, run it before you deploy this version: the Worker reads the new column). It adds a `login` column to `weekpost_tokens` (existing tokens stay `instagram`) and lets `expires_at` be empty, so the previous Worker keeps running.
- To use `weekpost metrics`, generate a NEW token in the Meta panel with the `instagram_business_manage_insights` permission added, then run `npx weekpost token <account>`. Tokens made before this release lack it. Publishing works without this step.
- Existing projects do not get the new agent rules, because `init` writes them only into new projects. Copy them from the template: the two `metrics --write` and `metrics --issue` lines of `.claude/settings.json`, and the `metrics` rules of `.codex/rules/weekpost.rules`.

### Improvements

- After installing a new weekpost, run `weekpost upgrade --plan` to see, without writing anything, which generated files change (with a diff for those you edited), what blocks the upgrade, and the pending migrations. Exits 1 when something blocks; `--json` is available. Applying the upgrade isn't available yet. A lint error in a week whose posts have all gone out is only a warning, but its `posts.yaml` must still pass the new schema (a schema error blocks even in a past week: add the missing field or delete the week).
- `weekpost metrics` reads Instagram Insights and prints a weekly report with an Attention list; `--write` stores the numbers, `--issue` keeps one issue per week, `--json` prints the data. The two writing flags are blocked for Claude Code in the template, and Codex asks you before running any `metrics` command. Reading Insights needs the `instagram_business_manage_insights` permission (see "You need to do").
- `weekpost init` writes `weekpost.lock.json`: the weekpost version, the answers (no secrets) and a sha256 for each generated file. Commit it; a later upgrade uses it to tell the files you edited from the ones it can replace.
- New `weekpost_metrics` table (migration 0005) and queue-adapter reads for Instagram Insights.
- Optional `metrics.extra` in `weekpost.config.ts`: an async function of yours (30 s, up to 10 rows, label up to 60 and value up to 120 characters) whose numbers join the weekly report; its secrets come from the optional `WEEKPOST_METRICS_EXTRA_ENV`, a dotenv secret in the `weekpost` environment or a shell variable. A failure or a row over the limits becomes an Attention line. Off by default; see docs/operate.md.
- The Instagram client can talk to either Meta host: `graph.instagram.com` (Instagram Login, the default for every existing token) or `graph.facebook.com` (Unified login). The queue stores the mode per token (migration 0006); a token without an expiry is never refreshed and never raises an expiry alert. Nothing changes for existing accounts.
- Tokens from Meta's "API setup with Unified login" (the only setup newer Meta apps offer) work alongside Instagram Login tokens, per account. `weekpost token` finds out which kind a token is (`--login=instagram|unified` to say it yourself), checks that it can see the configured account, asks how long it lasts ("never" by default) and saves the mode with it; it refuses a Unified login token until migration 0006 is applied. The Worker publishes each post through the API of its account's token and never tries to renew a Unified login token. `weekpost doctor` checks each token on its own API, shows a `token.<account>.login` line, reports a token without expiry as ok, and warns two weeks ahead about a Unified login token made with a 60-day expiry.
- `weekpost metrics` reads each account through the API of its token: Unified login accounts on `graph.facebook.com`, without `profile_views` and `website_clicks` (Meta does not list them for that API, and one unknown metric would fail the whole account request). A token without an expiry gets no expiry line in the report, and the "cannot read Insights" fix names the right Meta setup and permission for each kind of token.
- The setup guide (`docs/setup.md` step 4, the `setup-guide` skill and the troubleshooting table) now walks through "API setup with Unified login", the only setup new Meta apps offer: business portfolio, a configuration with `instagram_basic`, `instagram_content_publish` and `instagram_manage_insights`, a token that never expires, and the Instagram tester invite. The Instagram login steps stay as a short note for older apps.
- `weekpost --version` prints the installed version.
- Release script that stamps this file, sets the package version and builds the tarball.
- Codex support: `weekpost init` links `.agents/skills` to `skills/`, adds a "Skills" section to `AGENTS.md`, and writes `.codex/config.toml` and `.codex/rules/weekpost.rules` with the same limits as the Claude Code deny list, as far as Codex rules allow. See [docs/codex.md](docs/codex.md).
