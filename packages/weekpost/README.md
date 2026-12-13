# weekpost

Your app's weekly social media, as code.

An AI agent drafts the week in a pull request. You review the copy. weekpost generates the media (carousels, Stories, Reels with voice-over), you approve the exact preview, and a worker publishes it to Instagram on schedule.

> **Status:** pre-alpha.

```sh
npm init -y   # only if there is no package.json yet
npm pkg set allowScripts.ffmpeg-static=true --json   # lets npm 12+ download ffmpeg, which Reels need
npm i -D weekpost
npx playwright install chromium
npx weekpost init
```

Setup, operation and security: see the [full README](https://github.com/SchulzWill/weekpost#readme).

## License

[MIT](LICENSE)
