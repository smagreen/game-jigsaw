# Jigsaw

A relaxing browser jigsaw puzzle for iPad and desktop. No server, no account: progress stays on the device.

Design: [docs/specs/2026-12-26-jigsaw-design.md](docs/specs/2026-12-26-jigsaw-design.md).

```sh
npm install
npm run dev        # local dev server
npm test           # unit tests (Vitest)
npm run e2e        # browser tests (Playwright: Chromium, Firefox, iPad WebKit)
npm run build      # typecheck + production build into dist/
```

On Linux the iPad (WebKit) tests need `sudo apt-get install libavif16` once. To skip them: `npx playwright test --project chromium --project firefox`.
