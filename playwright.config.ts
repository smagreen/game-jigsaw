import { defineConfig, devices } from '@playwright/test'

// Runs against a real (non-production-mode) build so the `__jigsaw` test hook exists.
// WebKit with iPad emulation stands in for Safari on an iPad; on Linux it needs
// `sudo apt-get install libavif16` once.
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  reporter: 'list',
  use: { baseURL: 'http://localhost:5310' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'ipad', use: { ...devices['iPad Pro 11 landscape'] } },
  ],
  webServer: {
    command: 'vite build --mode test --outDir dist-test && vite preview --outDir dist-test --port 5310 --strictPort',
    url: 'http://localhost:5310',
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
