import type { Exercise, Plan, Mode, Run, Step } from './types'

let owner = ''
export function bindProfile(id: string) {
  owner = id
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}
export async function api<T>(
  path: string,
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  let response: Response
  try {
    response = await fetch('/api/' + path, {
      method,
      signal: signal ?? AbortSignal.timeout(12000),
      headers: {
        'X-Physio': 'local',
        ...(owner ? { 'X-Profile': owner } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ApiError('The local service is offline. Start AI-Physio and retry.', 0)
  }
  const data = await response.json().catch(() => null)
  if (!response.ok || !data)
    throw new ApiError(
      data?.error || 'The local service could not complete the request.',
      response.status,
    )
  return data
}
export const newStep = (ex: Exercise): Step => ({
  exercise: ex.id,
  target: ex.timed ? 10 : 5,
  sets: 1,
  side: 'left',
  rest: 15,
})
export const start = (plan: Plan, mode: Mode, id = crypto.randomUUID()) =>
  api<Run>('runs', 'POST', { ...plan, mode, id })
export const runPath = (id: string) => 'runs/' + encodeURIComponent(id)
export const info = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Please try again.'
