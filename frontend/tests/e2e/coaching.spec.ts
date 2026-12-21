import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const movement = (page: Page) => page.getByRole('combobox', { name: 'Demo movement' })
const firstDemo = async (page: Page) => {
  await page.goto('/')
  await button(page, 'Try demo').first().click()
  await expect(button(page, 'Start set')).toBeEnabled()
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    let playing: SpeechSynthesisUtterance | undefined
    // A native utterance only accepts a real SpeechSynthesisVoice.
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class {
        constructor(public text: string) {}
      },
    })
    const engine = {
      getVoices: () => [{ lang: 'en-US', voiceURI: 'test', name: 'Local test', localService: true }],
      speak: (u: SpeechSynthesisUtterance) => {
        const data = document.body.dataset
        if (playing) data.overlap = 'yes'
        data.spoken = u.text
        playing = u
        u.onstart?.call(u, {} as SpeechSynthesisEvent)
        setTimeout(() => {
          if (playing === u) {
            playing = undefined
            u.onend?.call(u, {} as SpeechSynthesisEvent)
          }
        }, 650)
      },
      cancel: () => {
        playing = undefined
        document.body.dataset.cancelled = 'yes'
      },
    }
    Object.defineProperty(window, 'speechSynthesis', { value: engine, configurable: true })
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: () => {
        document.body.dataset.camera = 'requested'
        throw new Error('Demo must never use the camera')
      },
    })
  })
})

test('configure from library, assess a cycle with a fault, download reports and revisit analytics', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Start assessment' }).click()
  await page.getByRole('searchbox', { name: 'Search exercises' }).fill('squat')
  await page.locator('a[href="/exercise/squat"]').click()
  await page.getByLabel('Reps').fill('3')
  await button(page, 'Try demo').click()
  await expect(page.getByText('No camera used')).toBeVisible()
  await button(page, 'Start set').click()
  await expect(page.getByTestId('count')).toHaveText('1', { timeout: 13000 })
  await expect(page.getByTestId('cue')).toContainText('Rep in range.')
  const issue = 'Keep your torso more upright.'
  await expect(page.getByTestId('cue')).toContainText(issue)
  await expect(page.locator('body')).toHaveAttribute('data-spoken', issue)
  await expect(page.getByTestId('cue')).toContainText('Left hip')
  await expect(page.getByTestId('count')).toHaveText('2')
  await expect(page.getByText('1 of 2 reps in range')).toBeVisible()
  await expect(page).toHaveURL(/\/session\//, { timeout: 10000 })
  await expect(page.locator('body')).not.toHaveAttribute('data-overlap', 'yes')
  await expect(page.locator('body')).not.toHaveAttribute('data-camera', 'requested')
  await expect(page.locator('.metric-grid')).toContainText('2 / 3')
  await expect(page.locator('.score')).toHaveText('67%')
  await page.getByText(/Rep details/).click()
  await expect(page.locator('tbody tr')).toHaveCount(3)
  await expect(page.locator('tbody tr').nth(1)).toContainText(issue)
  for (const ext of ['PDF', 'CSV']) {
    const file = page.waitForEvent('download')
    await page.getByRole('link', { name: 'Export ' + ext }).click()
    const item = await file
    expect(item.suggestedFilename()).toMatch(new RegExp(ext.toLowerCase() + '$'))
    const data = await readFile(await item.path())
    if (ext === 'PDF') expect(data.toString('ascii', 0, 5)).toBe('%PDF-')
    else expect(data.toString('utf8')).toContain(issue)
  }
  const url = page.url()
  await page.locator('main').getByRole('link', { name: 'Analytics' }).click()
  await expect(page.locator('.metric-grid')).toContainText('67%')
  await page.getByLabel('Time interval').selectOption('week')
  await page.getByLabel('Metric').selectOption('form')
  await expect(page.locator('.recharts-surface').first()).toBeVisible()
  await button(page, 'My sessions').click()
  await expect(page.getByText('No finished sessions here')).toBeVisible()
  await page.goto('/history?mode=demo')
  await page.reload()
  await expect(page.locator('.run-row')).toHaveCount(1)
  await page.locator('.run-row').click()
  await expect(page).toHaveURL(url)
  await expect(page.locator('.score')).toHaveText('67%')
  await button(page, 'Delete session').click()
  await button(page, 'Delete permanently').click()
  await expect(page).toHaveURL(/history/)
  await expect(page.getByRole('heading', { name: /No |Your |Nothing |Start /i }).first()).toBeVisible()
  await expect(page.locator('.run-row')).toHaveCount(0)
})

test('neutral loss and correction, mute, pause, reset, switch to timed work and end', async ({
  page,
}) => {
  await firstDemo(page)
  await button(page, 'Test speaker').click()
  await expect(page.locator('body')).toHaveAttribute('data-spoken', /Audio is ready/)
  await button(page, 'Mute').click()
  await expect(page.locator('body')).toHaveAttribute('data-cancelled', 'yes')
  await button(page, 'Unmute').click()
  await movement(page).selectOption('fault')
  await button(page, 'Start set').click()
  await expect(page.getByTestId('cue')).toHaveClass(/alert|adjust/)
  await expect(page.locator('body')).toHaveAttribute('data-spoken', 'Keep your torso more upright.')
  await movement(page).selectOption('lost')
  await expect(page.getByTestId('cue')).toContainText('No person detected')
  await expect(page.getByTestId('cue')).toHaveClass(/neutral/)
  await expect(page.locator('.scene svg')).toHaveCount(0)
  await button(page, 'Pause').click()
  await expect(page.locator('.tracking')).toContainText('Paused')
  await expect(page.getByTestId('count')).toHaveText('0')
  await button(page, 'Resume').click()
  await expect(button(page, 'Start set')).toBeDisabled()
  await movement(page).selectOption('good')
  await button(page, 'Start set').click()
  await expect(page.getByTestId('count')).toHaveText('1', { timeout: 13000 })
  await button(page, 'Reset set').click()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('count')).toHaveText('1')
  await button(page, 'Reset set').click()
  await button(page, 'Reset this set').click()
  await expect(page.getByTestId('count')).toHaveText('0')
  await button(page, 'Switch exercise').click()
  await page.getByRole('combobox', { name: 'Next exercise' }).selectOption('plank')
  await page.getByLabel('Seconds').fill('8')
  await button(page, 'Confirm switch').click()
  await expect(page.locator('h1')).toHaveText('Plank')
  await movement(page).selectOption('good')
  await button(page, 'Start set').click()
  await expect(page.getByTestId('count')).toHaveText('1')
  await button(page, 'End session').click()
  await button(page, 'Finish session').click()
  await expect(page).toHaveURL(/\/session\//)
  await expect(page.locator('main')).toContainText('best interval')
  await expect(page.locator('body')).not.toHaveAttribute('data-overlap', 'yes')
})

test('repeated starts, pause and resume, second tab, socket close and durable reconnect', async ({
  page,
  context,
}) => {
  await page.addInitScript(() => {
    const NativeSocket = window.WebSocket
    window.WebSocket = class extends NativeSocket {
      constructor(url: string | URL, protocols?: string | string[]) {
        super(url, protocols)
        window.addEventListener('interrupt', () => this.close(), { once: true })
      }
    }
  })
  await firstDemo(page)
  const duplicate = await context.newPage()
  await duplicate.goto(page.url())
  await expect(duplicate.getByRole('alert')).toContainText('already open in another tab')
  await duplicate.close()
  await page.bringToFront()
  await button(page, 'Start set').evaluate((el) => {
    ;(el as HTMLButtonElement).click()
    ;(el as HTMLButtonElement).click()
  })
  for (let i = 0; i < 2; i++) {
    await button(page, 'Pause').click()
    await button(page, 'Resume').click()
    await button(page, 'Start set').click()
  }
  await expect(page.getByTestId('count')).toHaveText('1', { timeout: 13000 })
  await page.evaluate(() => window.dispatchEvent(new Event('interrupt')))
  await expect(page.getByRole('alert')).toContainText('Connection lost')
  await button(page, 'Reconnect').click()
  await expect(page.getByTestId('count')).toHaveText('1')
  await page.reload()
  await expect(button(page, 'Continue set')).toBeEnabled()
  await expect(page.getByTestId('count')).toHaveText('1')
  await page.getByText('Save & exit').click()
  await expect(page.locator('.run-row')).toHaveCount(1)
  await expect(page.locator('.run-row')).toContainText('Resume')
})

test('handles a missing local voice, keyboard focus, fullscreen and focus mode', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => Object.defineProperty(window, 'speechSynthesis', { value: undefined }))
  await button(page, 'Try demo').first().click()
  await button(page, 'Test speaker').click()
  await expect(page.getByText(/No local voice/)).toBeVisible()
  const focus = button(page, 'Focus mode'),
    full = button(page, 'Fullscreen')
  await focus.focus()
  await page.keyboard.press('Enter')
  await expect(focus).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.tools')).not.toBeVisible()
  await expect(button(page, 'Start set')).toBeEnabled()
  await expect(page.getByRole('heading', { name: 'Practice setup' })).toBeHidden()
  await expect(page.getByTestId('cue')).toHaveClass(/guidance/)
  await expect(page.getByTestId('cue')).toBeVisible({ timeout: 1500 })
  await focus.click()
  await page.setViewportSize({ width: 844, height: 390 })
  await full.click()
  await expect(full).toHaveAttribute('aria-pressed', 'true')
  await expect(full).toBeInViewport()
  await expect(button(page, 'Start set')).toBeInViewport()
  await full.click()
  await expect(full).toHaveAttribute('aria-pressed', 'false')
})
