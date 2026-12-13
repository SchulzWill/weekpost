# weekpost

Your coding agent writes a week of Instagram posts in a pull request. You approve the exact preview once. A worker in your own account publishes it on schedule.

For developers who build with Claude Code or Codex and know they should post every week, but don't. The agent drafts the week's carousels, Reels and Stories from your brief. weekpost renders the images and voice-over, you check the real media and merge, and the week goes out without you opening Instagram. Under a dollar of AI media per week, at about three posts per week.

Instagram only. Needs your own Meta app, Supabase, Cloudflare and an OpenRouter key (about US$2–3/month), plus a one-time setup that your coding agent goes through alongside you.

> **Status:** pre-alpha. Node 22 or later.

<p align="center">
  <img src="https://github.com/SchulzWill/weekpost/raw/main/docs/assets/preview.png" alt="The weekpost preview of the example week: a carousel in two accounts, a Story and two Reels, each with its caption, and the week's cost at the top" width="560">
</p>

```sh
npm init -y   # only if there is no package.json yet
npm pkg set allowScripts.ffmpeg-static=true --json   # lets npm 12+ download ffmpeg, which Reels need
npm i -D weekpost
npx playwright install chromium
npx weekpost init
```

Setup, operation and security: see the [full README](https://github.com/SchulzWill/weekpost#readme).

weekpost is not affiliated with or endorsed by Meta.

## License

[MIT](https://github.com/SchulzWill/weekpost/blob/main/LICENSE)
