import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const folder = resolve('../tmp/visual')
const sizes = [
  [1920, 1080],
  [1440, 900],
  [1366, 768],
  [1024, 768],
  [768, 1024],
  [390, 844],
  [360, 800],
]
const themes = ['light', 'dark']
async function audit(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  return results.violations.map((rule) => ({
    rule: rule.id,
    impact: rule.impact,
    elements: rule.nodes.map((n) => ({ target: n.target, reason: n.failureSummary })),
  }))
}

test('review both themes across all requested screens and viewport sizes', async ({ page }) => {
  await mkdir(folder, { recursive: true })
  page.setDefaultTimeout(15000)
  const problems: string[] = []
  const records: Record<string, unknown> = {}
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.addInitScript(() => {
    if (!localStorage.getItem('physio-options'))
      localStorage.setItem('physio-options', JSON.stringify({ reduced: true, muted: true }))
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Try demo' }).first().click()
  await page.getByRole('button', { name: 'Start set' }).click()
  await expect(page).toHaveURL(/\/session\//, { timeout: 28000 })
  const report = page.url()
  const file = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Export PDF' }).click()
  await (await file).saveAs(resolve(folder, 'session.pdf'))
  async function capture(key: string, theme: string) {
    await page.evaluate(() => document.fonts.ready)
    for (const [width, height] of sizes) {
      const name = key + '-' + theme + '-' + width
      await page.setViewportSize({ width, height })
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      )
      const check = await page.evaluate(() => {
        const root = document.documentElement
        const controls = Array.from(document.querySelectorAll('button, a, select, input, summary'))
        const clipped = controls.flatMap((element) => {
          const { x, width, height } = element.getBoundingClientRect()
          if (width < 1 || height < 1 || element.classList.contains('skip')) return []
          const label = element.getAttribute('aria-label') || element.textContent?.trim().slice(0, 40)
          if (x < -1 || x + width > innerWidth + 1) return ['outside ' + label]
          if (width < 23 || height < 23) return ['small ' + label]
          return []
        })
        return { width: root.scrollWidth, height: root.scrollHeight, clipped }
      })
      if (check.width > width + 1) problems.push(name + ' width ' + check.width)
      for (const label of check.clipped) problems.push(name + ' ' + label)
      const violations = width === 1440 || width === 360 ? await audit(page) : []
      for (const v of violations) problems.push(name + ' ' + v.rule)
      records[name] = { ...check, violations }
      await page.screenshot({
        path: resolve(folder, name + '.jpg'),
        type: 'jpeg',
        quality: 88,
        animations: 'disabled',
      })
    }
    await writeFile(
      resolve(folder, 'results.json'),
      JSON.stringify({ records, problems, errors }, null, 2),
    )
  }
  for (const theme of themes) {
    await page.evaluate(
      (theme) =>
        localStorage.setItem('physio-options', JSON.stringify({ theme, muted: true, reduced: true })),
      theme,
    )
    for (const [key, url] of Object.entries({
      home: '/',
      library: '/library',
      details: '/exercise/squat',
      builder: '/routines',
      settings: '/settings',
      login: '/login',
      dashboard: '/dashboard',
      analytics: '/analytics?mode=demo',
      history: '/history?mode=demo',
      report,
    })) {
      await page.goto(url)
      await page.locator('h1').waitFor()
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
      if (key === 'analytics') await page.locator('.recharts-surface').first().waitFor()
      if (key === 'dashboard') await page.getByText('Ready for your first session?').waitFor()
      if (key === 'history') await page.locator('.run-row').first().waitFor()
      if (key === 'report') await page.locator('.score').waitFor()
      await capture(key, theme)
    }
    await page.goto('/exercise/squat')
    await page.getByLabel('Reps').fill('50')
    await page.getByRole('button', { name: 'Try demo' }).click()
    await expect(page.getByRole('button', { name: 'Start set' })).toBeEnabled()
    await capture('setup', theme)
    await page.getByLabel('Demo movement').selectOption('fault')
    await page.getByRole('button', { name: 'Start set' }).click()
    await expect(page.getByTestId('cue')).toHaveClass(/alert|adjust/)
    await capture('live', theme)
  }
  console.log('Reviewed', Object.keys(records).length, 'screenshots under', folder)
  expect(errors).toEqual([])
  expect(problems).toEqual([])
})
