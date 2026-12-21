import { test, expect, type Page } from '@playwright/test'

async function setup(page: Page) {
  await page.goto('/exercise/squat')
  await page.getByRole('combobox', { name: /side/i }).selectOption('right')
  await page.getByRole('button', { name: 'Camera setup' }).click()
  await expect(page).toHaveURL(/\/live\//)
}

for (const [name, message] of [
  ['NotAllowedError', 'Camera permission denied'],
  ['NotFoundError', 'Camera unavailable'],
  ['NotReadableError', 'Camera busy or interrupted'],
]) {
  test('camera failure and retry · ' + name, async ({ page }) => {
    await page.addInitScript((errorName) => {
      let attempts = 0
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
        value: async () => {
          attempts++
          throw new DOMException('private detail', attempts === 1 ? errorName : 'SecurityError')
        },
      })
    }, name)
    await setup(page)
    const alert = page.getByRole('alert')
    await expect(alert).toContainText(message)
    await expect(alert).not.toContainText('private detail')
    await expect(page.getByRole('button', { name: 'Start set' })).toBeDisabled()
    await page.getByRole('button', { name: 'Reconnect' }).click()
    await expect(alert).toContainText('permission denied')
    await page.getByText('Save & exit').click()
    await expect(page).toHaveURL(/\/history/)
  })
}

test('offline MediaPipe worker processes controlled pixels, loses tracking and releases the stream', async ({
  page,
  baseURL,
}) => {
  const remote: string[] = []
  const frames: number[] = []
  page.on('request', (r) => {
    if (new URL(r.url()).protocol.startsWith('http') && !r.url().startsWith(baseURL! + '/'))
      remote.push(r.url())
  })
  page.on('websocket', (ws) =>
    ws.on('framesent', ({ payload }) => {
      const cmd = JSON.parse(payload.toString())
      if (cmd.kind === 'frame') frames.push(cmd.points?.length)
    }),
  )
  await page.addInitScript(() => {
    localStorage.setItem('physio-options', JSON.stringify({ muted: true }))
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => {
        const img = new Image()
        img.src = '/sample-squat.png'
        await img.decode()
        const canvas = document.createElement('canvas')
        canvas.width = 960
        canvas.height = 720
        const ctx = canvas.getContext('2d')!
        const draw = () => {
          ctx.fillStyle = '#232323'
          ctx.fillRect(0, 0, 960, 720)
          if (!document.body.dataset.blank) ctx.drawImage(img, 0, 0, 960, 720)
        }
        draw()
        const stream = canvas.captureStream(30)
        const timer = setInterval(() => {
          if (stream.active) draw()
          else {
            clearInterval(timer)
            document.body.dataset.released = 'yes'
          }
        }, 33)
        return stream
      },
    })
  })
  await setup(page)
  const start = page.getByRole('button', { name: 'Start set' })
  await expect(start).toBeEnabled({ timeout: 25000 })
  await page.getByRole('button', { name: 'Left', exact: true }).click()
  await expect(page.locator('.guidance')).toContainText('Left knee')
  await expect(page.getByTestId('cue')).toHaveClass(/neutral/)
  await expect(start).toBeDisabled()
  await page.getByRole('button', { name: 'Right', exact: true }).click()
  await expect(start).toBeEnabled()
  await expect(page.locator('.measurements')).toContainText('Right knee', { ignoreCase: true })
  await expect(page.locator('.scene')).toHaveClass(/mirrored/)
  await page.getByRole('button', { name: 'Turn mirroring off' }).click()
  await expect(page.locator('.scene')).not.toHaveClass(/mirrored/)
  await page.getByRole('button', { name: 'Show skeleton' }).click()
  await expect(page.locator('.scene svg')).toHaveCount(0)
  await page.getByRole('button', { name: 'Show skeleton' }).click()
  await expect(page.locator('.scene svg')).toBeVisible()
  await expect(page.locator('.scene [data-joint="26"]')).toBeVisible()
  await expect(page.locator('.scene [data-joint="25"]')).toHaveCount(0)
  await start.click()
  await expect(page.getByTestId('cue')).toContainText('Keep your torso more upright.')
  await expect(page.getByTestId('count')).toHaveText('0')
  await page.getByRole('button', { name: 'Inspect assessment' }).click()
  await expect(page.locator('.inspector')).toContainText(/Model inference[\d.]+ ms/)
  await page.evaluate(() => {
    document.body.dataset.blank = 'yes'
  })
  await expect(page.getByTestId('cue')).toContainText('No person detected')
  await expect(page.getByTestId('cue')).toHaveClass(/neutral/)
  await expect(page.locator('.scene svg')).toHaveCount(0)
  await page.evaluate(() => {
    delete document.body.dataset.blank
  })
  await expect(page.locator('.tracking')).toContainText('Tracking ·')
  await page.getByText('Save & exit').click()
  await expect(page).toHaveURL(/\/history/)
  await expect(page.locator('body')).toHaveAttribute('data-released', 'yes')
  expect(frames).toContain(33)
  expect(frames).toContain(0)
  expect(remote).toEqual([])
})
