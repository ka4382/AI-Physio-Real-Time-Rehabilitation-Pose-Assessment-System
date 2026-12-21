import { defineConfig } from '@playwright/test'
import base from './playwright.config'

export default defineConfig({
  ...base,
  testDir: './tests/visual',
  timeout: 360000,
  workers: 1,
  outputDir: '../tmp/visual-results',
})
