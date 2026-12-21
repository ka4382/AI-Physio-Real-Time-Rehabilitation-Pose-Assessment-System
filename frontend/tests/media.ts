import type { Page } from '@playwright/test'

// Supply actual pixels to the production video and worker pipeline without camera access.
export async function controlledCamera(page: Page, width = 960) {
  await page.addInitScript((width) => {
    localStorage.setItem('physio-options', JSON.stringify({ muted: true }))
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => {
        const img = new Image()
        img.src = '/sample-squat.png'
        await img.decode()
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = Math.round(width * 0.75)
        const ctx = canvas.getContext('2d')!
        const draw = () => {
          ctx.fillStyle = '#232323'
          ctx.fillRect(0, 0, canvas.width, canvas.height)
          if (!document.body.dataset.blank) ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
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
  }, width)
}
