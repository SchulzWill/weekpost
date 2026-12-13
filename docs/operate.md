# Operate

Day-to-day use: the workflows, the queue commands, topic sources and the Worker logs. Back to the [README](../README.md).

## What the workflows do

| Workflow | When | Secrets |
|---|---|---|
| `weekpost-check` | every pull request that touches `content/` or the config | none |
| `weekpost-preview` | label `media-ok` on a pull request from a branch of the same repository, and again on every push while the label stays | `OPENROUTER_API_KEY` |
| `weekpost-enqueue` | push to `main` that touches a week folder, or manually with a pull request number (the job refuses any ref other than `main`) | `WEEKPOST_SUPABASE_URL`, `WEEKPOST_SUPABASE_KEY` (environment `weekpost`) |
| `weekpost-metrics` | every Monday at 08:00 UTC, or manually (the job refuses any ref other than `main`) | `WEEKPOST_SUPABASE_URL`, `WEEKPOST_SUPABASE_KEY` (environment `weekpost`); optional `WEEKPOST_METRICS_EXTRA_ENV` for your own extra numbers. The token needs `instagram_manage_insights` (Unified login) or `instagram_business_manage_insights` (older apps); without it the issue says so instead of failing |
| `weekpost-stories` | every hour, or manually (the job refuses any ref other than `main`) | the same two secrets as `weekpost-metrics`. Opens one issue (label `story`) per manual Story due in the next hour (and again for one from the last 24 hours that is still unresolved, so a late or skipped run loses nothing), and closes it once you record the Story as published or canceled with `weekpost resolve`. Without a fallback, weekpost never posts a manual Story. With one, it posts it at the fallback time if you haven't resolved it. The issue says when and how |

Set up before `weekpost-metrics` existed? Copy `.github/workflows/weekpost-metrics.yml` from the weekpost template (`node_modules/weekpost/template/.github/workflows/weekpost-metrics.yml`) into your repo, then run `gh label create metrics` (or `npx weekpost setup --apply --only=github.label`). `doctor` warns while the file is missing.

Set up before `weekpost-stories` existed? Run `npx weekpost upgrade --apply` (it adds the workflow), then `npx weekpost setup --apply --only=github.label` for the `story` label.

Several merges in a row all reach the queue: the enqueue runs once per merge and runs may overlap. Every queued row remembers the commit that wrote it (`--commit`, which the workflow sets to the merge commit), and a run only cancels or rewrites rows written by its own commit or an ancestor of it. So re-running an old merge, or two runs finishing out of order, never undoes what a newer merge queued: those rows are left alone and the comment lists them as skipped (`queued by a newer commit`). The workflow checks out the full history so git can answer that question.

The preview is kept as an artifact for 30 days. Open it with `npx weekpost preview <pr-number>` (needs the [GitHub CLI](https://cli.github.com)). If you merge without a preview, or the artifact has expired, the enqueue writes nothing and comments what to do: re-apply the label, which generates new media and needs a new review. Pull requests from forks never run the preview. The workflows have no `pull_request_target`, minimal permissions, and every third-party action pinned to a commit SHA.

## Operate

Every `posts.yaml` starts with `version: <n>`, the version of the file format it was written in (today `1`). A newer weekpost keeps reading the older versions, so updating the package never asks you to edit a week that is already written, and weekpost never rewrites one: the file on disk stays byte for byte as it was. `weekpost check` validates each week by the version it declares; a version this weekpost does not read gets an error that says which one.

The queue commands read `WEEKPOST_SUPABASE_URL` and `WEEKPOST_SUPABASE_KEY` (the secret key) from the environment or, at a terminal, from the local file `~/.config/weekpost/` that `setup` writes. Commands that write (`cancel`, `reschedule`, `resolve`, `restore`, `first-post`, `enqueue`, `token`) do not read that file without a terminal; there, set the variables in the environment (CI does). `status` and `doctor` always read the file. Without `--yes`, the commands that change a post show the before and after and ask.

```sh
npx weekpost status                      # posts not finished yet (scheduled, publishing, failed, or manual: a Story you post by hand from `package`, because the Instagram API cannot add the link sticker)
npx weekpost status --week=2026-W45      # one week, any state
npx weekpost status --failed --json
npx weekpost cancel <post-id> --account=en
npx weekpost restore <post-id> --account=en                              # undo a cancel (scheduled again; a Story goes back to manual)
npx weekpost reschedule <post-id> --account=en --at="2026-11-09 18:30"   # local time of the account
npx weekpost reschedule <post-id> --account=en --at="2026-11-09 18:30" --rearm   # a failed post: try again
npx weekpost resolve <post-id> --account=en --published=<permalink>      # stuck in publishing: it did go out
npx weekpost resolve <post-id> --account=en --not-published              # stuck in publishing: it did not
npx weekpost resolve <post-id> --account=en --published                  # manual Story: you already posted it (the link is optional)
npx weekpost resolve <post-id> --account=en --not-published              # manual Story: cancel it, it will not be posted
npx weekpost package 2026-W45            # caption, time and media per post, for posting by hand (manual Stories)
npx weekpost metrics                     # read Instagram Insights and print the weekly report (writes nothing)
```

`metrics` reads Instagram Insights and prints a weekly report:

- **What it reads:** the posts of the last 14 days, and for each account the totals of the last 7 days plus the follower count.
- **What it prints:** per account, the posts and some extra numbers, then an Attention list (failed or stuck posts, a stopped queue, tokens close to expiry, a token without the Insights permission, Stories to post by hand this week, Stories past their time that nobody resolved, missing data). Each line comes with the command that fixes it; for a Story that is `npx weekpost resolve <post-id> --account=<a> --published` (link optional) once you posted it, or `--not-published` if it will not be posted.
- `--json` prints the data instead of the text.
- `--write` stores the numbers in `weekpost_metrics`.
- `--issue` creates or rewrites one GitHub issue per week, titled `weekpost metrics: <YYYY-Www>` (label `metrics`). It needs the repository and a token that may write issues: from `GITHUB_REPOSITORY` and `GITHUB_TOKEN`, or `--repo=<owner/name>`. To run it yourself: `GITHUB_TOKEN=$(gh auth token) npx weekpost metrics --issue --repo=<owner/name>`.
- The `weekpost-metrics` Action runs `metrics --write --issue` every week, so you do not need to. You can still run it by hand from a terminal (your agent cannot: Claude Code blocks it and Codex asks first). To trigger the Action now: `gh workflow run weekpost-metrics`.
- Missing data never fails the run: it becomes an Attention line. Reading Insights needs the Insights permission on the token: `instagram_manage_insights` (Unified login) or `instagram_business_manage_insights` (older apps). On a Unified login token the report has no profile views or link taps.

#### Extra numbers from your own code

`metrics.extra` in `weekpost.config.ts` is off by default. Set it to an async function that returns up to 10 `{ label, value }` rows, and they appear under "Extra numbers" in the report:

```ts
export default defineConfig({
  // ...
  metrics: {
    extra: async ({ from, to, env, signal }) => {
      // from, to: ISO 8601 UTC timestamps, the 7 days before the run (use from.slice(0, 10) for a date)
      // accounts: the account keys; env: see below; signal: aborted after 30 s
      const url = `https://example.com/api/signups?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
      const res = await fetch(url, { headers: { authorization: `Bearer ${env.SIGNUPS_TOKEN}` }, signal });
      if (!res.ok) throw new Error(`signups ${res.status}`);
      const { count } = (await res.json()) as { count: number };
      return [{ label: "Sign-ups from Instagram", value: count }];
    },
  },
});
```

- It is your code in your repository, trusted like the rest of the config, and runs in the same process with a 30 s limit (`signal` is aborted when it expires).
- `from`, `to`: ISO 8601 UTC timestamps such as `2026-10-25T08:00:00.000Z`, a rolling 7 days ending at the run (not the ISO week of the issue title). Use `from.slice(0, 10)` for a date.
- `env` is parsed from `WEEKPOST_METRICS_EXTRA_ENV` (dotenv: one `KEY=value` per line, `#` comments, no `export`). At a terminal: `WEEKPOST_METRICS_EXTRA_ENV=$'SIGNUPS_TOKEN=abc' npx weekpost metrics`. In CI: a secret with that name in the GitHub environment `weekpost`. Nothing else from the environment is passed.
- Labels are up to 60 characters and values (text or a finite number) up to 120. A row that breaks a limit or has the wrong type is dropped, and rows after the tenth are cut; each becomes one Attention line.
- An exception, a rejection, a timeout or a result that is not an array becomes one Attention line. The rest of the report and the exit code are unaffected. The text is cleaned like the rest of the report. The error message is not copied into the report (it may hold data); log with `console.error`, which prints to the terminal or the Action log.

`token` needs a terminal (it refuses to run from an agent shell). Copy the token from the Meta dashboard (Generate access tokens, [setup step 4](setup.md#4-create-the-accounts)) and run `npx weekpost token en`. It reads the clipboard (or a hidden prompt with `--prompt`), finds out whether the token is from Unified login or the older Instagram login, confirms on the Graph API that it sees the account's handle and may publish, saves it in `weekpost_tokens` and clears the clipboard. A Unified login token is saved without an expiry (it asks; answer `never`). An Instagram login token is saved for 59 days and the Worker renews it. It never prints the token.

`first-post` checks that your Worker really publishes. After `token`, run `npx weekpost first-post en --caption="Hello"` in a terminal (`--yes` skips the confirmation but never the terminal): it confirms the account handle, renders a plain card with your brand name (no paid API), queues it for about a minute ahead and watches the queue for up to 15 minutes (`--timeout=<minutes>`; the Worker's cron runs every 5 minutes), then prints the permalink. **The post is public on the real account**, so the caption is yours and required (without `--caption` it asks). If it fails, it translates the Worker's error and points to the step in [docs/setup.md](setup.md) to fix. Repeating the command the same day never queues a second post: it finds the existing row and keeps watching it. Delete the post on Instagram when you are done; weekpost does not delete media.

`cancel` works on posts that have not gone out, and `restore` undoes it (it refuses a publish time already past unless you add `--allow-past`, because the post would go out at once). `reschedule` only moves scheduled posts (or failed ones with `--rearm`), and the new time wins over later merges until the YAML changes again. `resolve` works on a post stuck in `publishing` for more than 30 minutes (its link is required for `--published`), and on a manual Story, with no wait: `--published` means you already posted it (the link is optional) and `--not-published` cancels it, so it will not be posted. Failed posts are retried up to 3 times, waiting 5 and then 10 minutes, before they stay `failed`.

### Topic sources

`sources` in `weekpost.config.ts` is an optional list of adapters (`{ name, pull(query, ctx) }` returning `{ id, title, url, publishedAt, outlet?, originalUrl?, summary?, tags? }[]`). `npx weekpost sources pull 2026-W45` asks each one for the previous ISO week, strips HTML and control characters, cuts long fields, keeps only `https://` URLs, removes duplicates and writes `content/2026-W45/sources.json`. Adapters get only the `WEEKPOST_SOURCE_*` variables from the environment and `.env.local`. Exit codes: 0 items (or no source configured), 4 no items in the window, 1 a source failed.

The built-in `ideasFile` reads lines like `- an idea — https://example.com/page` from a file in your repo and dates each one by the commit of its line:

```ts
import { defineConfig, ideasFile } from "weekpost";
export default defineConfig({ /* ... */ sources: [ideasFile({ path: "content/ideas.md" })] });
```

### Reading the Worker logs

The Worker logs one JSON line per event. In the Cloudflare dashboard, open the Worker's logs and filter by `ERROR`.

| Event | What it means | What to do |
|---|---|---|
| `ERROR_no_token` | no account has a token | run `npx weekpost token <account>` ([setup](setup.md#6-save-the-token), step 6) |
| `ERROR_token_expiring` | a token has fewer than 7 days left | Instagram login: check that renewal works; if `ERROR_token_refresh` also shows, generate a new token and run `npx weekpost token <account>`. Unified login: weekpost cannot renew it; generate a new token with the expiry set to **Token will never expire**, then `npx weekpost token <account>` |
| `ERROR_token_refresh` | Meta refused the renewal | the token may be revoked or too new (needs 24 hours); run `npx weekpost token <account>` with a new token |
| `ERROR_post` | the database could not record a post's state; the post stays in `publishing` | run `status`, then `resolve` once you know whether it went out |
| `ERROR_record_published` | the post went live but recording it failed | `resolve --published=<permalink>` with the link from the account |
| `ERROR_post_stuck_publishing` | a post has been in `publishing` for over 30 minutes | check the account, then `resolve` |
| `ERROR_budget` | the run could not fit the planned posts in the subrequest limit (50 on the free plan) and took fewer | no action; lower `WEEKPOST_MAX_POSTS_PER_RUN` if it repeats |
| `ERROR_maintenance` | cleaning old media or looking for stuck posts failed | usually temporary; check the Supabase status if it repeats |
| `ERROR_run` | the whole run failed | read the `error` field; usually a wrong URL or key |

A post that fails but is still retried logs `post_failed` without the `ERROR` prefix. When it fails for good, `status --failed` lists it with the reason. The Worker does not notify you: the weekly metrics issue lists failed posts, and between issues you can run `status --failed` (or `metrics`) after publishing days.

## Stories

Each Story is `auto` or `manual`.

- **`auto`:** the Worker posts the image at its scheduled time. Meta's API cannot add a link sticker and Stories carry no caption, so the image carries the post's `cta` text instead (for example "Link in bio"). Nothing to do by hand.
- **`manual`** (the default): you post it by hand with the link sticker. The `weekpost-stories` workflow opens an issue up to an hour before, `package` gives you the files, and `resolve --published` closes it. With `stories.fallbackAfterMinutes` set (off by default), a manual Story you haven't resolved by its time plus that many minutes is posted by the Worker with the CTA image, no caption and no sticker. If you post by hand, run `resolve --published` before that time, or the Story goes out twice. Without a fallback, an unresolved manual Story is never posted; it stays in the queue and the weekly metrics issue lists it until you run `resolve`. The issue closes once the Story is published or canceled.

Where to set it:

```ts
// weekpost.config.ts: the default for every Story
stories: {
  publish: "manual",          // or "auto"
  fallbackAfterMinutes: null, // manual only: minutes after the Story's time (15 to 1380), or null for no fallback
}
```

```yaml
# posts.yaml: one Story
story:
  text: { en: "..." }
  publish: auto               # overrides stories.publish
```

To change a Story's mode, run `generate` again, then open the pull request and merge it as usual. The enqueue updates a queued Story while it is `scheduled` or `manual`; one already `publishing` or `published` is left alone. `generate` is needed because the image differs: an `auto` Story shows the post's `cta` text in the bottom strip, while a `manual` one leaves that strip free for the link sticker. Changing `stories.fallbackAfterMinutes` needs `generate` again for the weeks not yet enqueued; the enqueue refuses a week generated with a different value.

Stories that weekpost posts (`auto`, or at the fallback time) count toward the account's publishing limit on Instagram (100 API posts per 24 hours), like any other post.

## AI label

weekpost tells Instagram when a post contains AI-generated media, so Instagram can show its AI label on the post. A post counts when it has an image generated from an `image_prompt` (any carousel slide, Reel segment or Story image), or when it is a Reel published with voice (the narration is an AI voice). A Reel that uses only your own photo (`image_file` on its single segment, no `image_prompt`) and is published `silent`, or a Story without an `image_prompt`, is not marked. The Worker sends Meta's `is_ai_generated=true` with the post (on a carousel, only on the carousel itself, never on its slides).

It is on by default. To turn it off, set it explicitly:

```ts
// weekpost.config.ts
media: { aiDisclosure: false },
```

With it off, weekpost does not tell Instagram, and disclosing AI-generated content there is your responsibility. The "Illustrative images." line at the end of the caption stays either way.

The enqueue (the step that runs when you merge) applies the setting. A change reaches posts already queued the next time their week is enqueued, as long as they are still `scheduled`, `manual` or `failed`. To enqueue a week again, merge a change to that week's folder, or run the `weekpost-enqueue` workflow by hand with the number of the week's merged pull request (`gh workflow run weekpost-enqueue -f pr=<number>`); that works only while the pull request's preview artifact exists (30 days). It needs migration `0008_ai_disclosure.sql` (`npx weekpost upgrade --apply`). Without it, the enqueue on your next merge fails. Posts queued before the migration go out without the label until their week is enqueued again.

## Limits

- **Worker subrequests:** one cron every 5 minutes. The free Cloudflare plan allows 5 crons per account and 50 subrequests per run. With the default of 2 posts per run, two carousels of 10 images fit (priced at 20 subrequests each in the worst case: 3 status checks and 2 attempts to record). The publisher counts the real calls before claiming, so when a token renewal takes part of the budget it claims fewer posts and the rest wait for the next run.
- **GitHub Actions minutes:** the check takes a few minutes. The preview runs again on every push while the `media-ok` label is on. The media cache keeps you from paying the media API twice, but a private repository spends minutes each time. Remove the label while you keep editing and add it back for the final preview.
- **Supabase storage:** media is deleted 7 days after publishing, so storage stays small.
- **Weekly media cap:** in the GitHub workflows `budget.weeklyUsd` is counted per pull request, not per week: each pull request starts a fresh cost record, so N pull requests for the same week can spend up to N times the cap.
