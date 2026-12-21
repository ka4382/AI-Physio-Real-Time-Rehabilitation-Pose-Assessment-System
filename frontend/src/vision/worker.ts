import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision'
import type { Point } from '../types'
let detector: PoseLandmarker | undefined

async function load() {
  const started = performance.now()
  const files = await FilesetResolver.forVisionTasks('/vision', true)
  detector = await PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: '/vision/pose_landmarker_lite.task', delegate: 'CPU' },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.7,
    minPosePresenceConfidence: 0.7,
    minTrackingConfidence: 0.7,
  })
  self.postMessage({ kind: 'ready', init: performance.now() - started })
}
self.onmessage = async ({
  data,
}: {
  data: { kind: 'init' | 'dispose' | 'detect'; image?: ImageBitmap; time: number }
}) => {
  try {
    if (data.kind === 'init') {
      await load()
      return
    }
    if (data.kind === 'dispose') {
      detector?.close()
      detector = undefined
      self.close()
      return
    }
    if (!detector || !data.image) throw new Error('Frame unavailable')
    const start = performance.now()
    const { width, height } = data.image
    const result = detector.detectForVideo(data.image, data.time)
    const points = (result.landmarks[0] ?? []).map(({ x, y, visibility }): Point => [x, y, visibility])
    self.postMessage({ kind: 'result', points, width, height, latency: performance.now() - start })
  } catch {
    self.postMessage({
      kind: 'error',
      message: detector
        ? 'Could not read the camera frame.'
        : 'Could not load local pose tracking. Check the model files and WebGL support.',
    })
  } finally {
    data.image?.close()
  }
}
