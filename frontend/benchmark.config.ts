import { defineConfig } from '@playwright/test'
import base from './playwright.config'
export default defineConfig({
  ...base,
  use:
    process.env.PHYSIO_CHROME === '1'
      ? { ...base.use, channel: 'chrome', launchOptions: { args: ['--enable-gpu'] } }
      : base.use,
  testDir: './tests/benchmark',
  timeout: 240000,
  workers: 1,
  outputDir: '../tmp/benchmark-results',
})
