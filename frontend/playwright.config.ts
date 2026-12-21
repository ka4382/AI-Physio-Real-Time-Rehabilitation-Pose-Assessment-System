import { defineConfig } from '@playwright/test'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'

const port = Number(process.env.TEST_PORT ?? 8876)
const baseURL = 'http://127.0.0.1:' + port
const python =
  process.env.PHYSIO_PYTHON ??
  (process.platform === 'win32' ? '.studio/Scripts/python.exe' : '.studio/bin/python')
const database = resolve(tmpdir(), 'physio-tests-' + randomUUID() + '.sqlite3')
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60000,
  expect: { timeout: 10000 },
  fullyParallel: false,
  workers: 2,
  reporter: 'list',
  use: {
    baseURL,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
  webServer: {
    command: '"' + python + '" app.py',
    cwd: resolve('..'),
    url: baseURL + '/api/health',
    reuseExistingServer: false,
    env: {
      PHYSIO_DB: database,
      PHYSIO_LEGACY_DB: '',
      PHYSIO_PORT: String(port),
      PHYSIO_HOST: '127.0.0.1',
      PHYSIO_SECURE_COOKIE: '0',
    },
    timeout: 30000,
  },
})
