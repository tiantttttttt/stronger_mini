import { shallowRef } from 'vue'

const apiBaseURL = 'http://127.0.0.1:8080/api/v1'

export interface PageMeta {
  total: number
  page: number
  limit: number
}

export interface ExerciseQuery {
  keyword?: string
  body_part?: number
  equipment?: number
  page?: number
  limit?: number
}

export interface Exercise {
  id: string
  code: string
  name_zh: string
  name_en: string
  body_part: number
  equipment: number
  difficulty: number
  movement_mode: 1 | 2
  counting_mode: 1 | 2 | 3
  default_reps: number | null
  default_hold_seconds: number | null
  external_load_multiplier: number
}

export interface ExerciseList extends PageMeta {
  items: Exercise[]
}

export interface ExerciseMuscle {
  id: string
  name_zh: string
  body_region: string
  functional_summary: string
  source_url: string
  role: 1 | 2 | 3
  display_order: number
}

export interface ExerciseDetail extends Exercise {
  default_phase_plan: { cue: string; seconds: number }[]
  start_position: string
  steps: string[]
  breathing_cue: string | null
  key_cues: string[]
  common_mistakes: string[]
  contraindication_note: string | null
  source_refs: string[]
  muscles: ExerciseMuscle[]
}

export const WorkoutStatus = { Active: 1, Completed: 2, Discarded: 3 } as const
export type WorkoutStatus = typeof WorkoutStatus[keyof typeof WorkoutStatus]
export const WorkoutSetStatus = { Pending: 1, Running: 2, Completed: 3, Cancelled: 4 } as const
export type WorkoutSetStatus = typeof WorkoutSetStatus[keyof typeof WorkoutSetStatus]

export interface WorkoutRecord {
  id: string
  status: WorkoutStatus
  started_at: string
  completed_at?: string
  discarded_at?: string
}

export interface PrimaryMuscle {
  code: string
  name_zh: string
}

export interface MuscleStat extends PrimaryMuscle {
  completed_set_count: number
}

export interface WorkoutStat extends WorkoutRecord {
  duration_seconds?: number
  completed_exercise_count?: number
  completed_set_count?: number
  total_reps?: number
  total_volume_kg?: string
  average_rpe: string | null
  primary_muscles: MuscleStat[]
}

export interface WorkoutQuery {
  status?: WorkoutStatus
  page?: number
  limit?: number
}

export interface WorkoutList extends PageMeta {
  items: WorkoutStat[]
}

export interface ExerciseAverage {
  exercise_id: string
  average: number
  volume: number
  reps: number
  hold: number
}

export interface WorkoutAverages {
  exercises: ExerciseAverage[]
  plan: { count: number; volume: number; reps: number; hold: number; total: number | null } | null
}

export interface WorkoutDetail extends WorkoutStat {
  server_time: string
  exercises: WorkoutExercise[]
}

export interface WorkoutExercise {
  id: string
  workout_id: string
  exercise_id: string
  exercise_order: number
  exercise_code_snapshot: string
  exercise_name_zh_snapshot: string
  exercise_name_en_snapshot: string
  movement_mode_snapshot: 1 | 2
  counting_mode_snapshot: 1 | 2 | 3
  external_load_multiplier_snapshot: number
  primary_muscles_snapshot: PrimaryMuscle[]
  sets: WorkoutSet[]
}

export interface WorkoutSet {
  id: string
  workout_exercise_id: string
  set_order: number
  target_reps: number | null
  target_hold_seconds: number | null
  actual_reps: number | null
  actual_hold_seconds: number | null
  weight_kg: string
  rpe: string | null
  status: WorkoutSetStatus
  phase_plan_snapshot: { cue: string; seconds: number }[]
  started_at: string | null
  ended_at: string | null
  actual_duration_seconds: number | null
  rest_before_seconds: number | null
  client_request_id: string
}

export interface UpdateWorkout {
  status: typeof WorkoutStatus.Completed | typeof WorkoutStatus.Discarded
}

type TargetValue = { target_reps: number; target_hold_seconds?: never } |
  { target_hold_seconds: number; target_reps?: never }
type ActualValue = { actual_reps: number; actual_hold_seconds?: never } |
  { actual_hold_seconds: number; actual_reps?: never }

// 仅携带请求 ID 可重试已有创建；实际新增仍由服务端校验目标和重量。
export type CreateWorkoutSet = { client_request_id: string } & Partial<TargetValue & { weight_kg: string }>
export type PlannedExercise = { exercise_id: string; set_count: number; weight_kg: string } & TargetValue
export type UpdateWorkoutSet =
  ({ status: typeof WorkoutSetStatus.Pending; weight_kg: string } & TargetValue) |
  { status: typeof WorkoutSetStatus.Running; rest_before_seconds?: number } |
  ({ status: typeof WorkoutSetStatus.Completed; weight_kg: string; actual_duration_seconds?: number; rpe?: string | null } & ActualValue) |
  { status: typeof WorkoutSetStatus.Completed; correct_result: true; weight_kg: string; actual_reps: number } |
  { status: typeof WorkoutSetStatus.Cancelled }

export interface WorkoutDayStat {
  date: string
  workout_count: number
  duration_seconds: number
  completed_set_count: number
  total_volume_kg: string
}

export interface WorkoutStatistics {
  range: '7d' | '30d'
  workout_count: number
  duration_seconds: number
  completed_set_count: number
  total_volume_kg: string
  daily: WorkoutDayStat[]
  primary_muscles: MuscleStat[]
}

export interface LoginSession {
  user_id: string
  access_token: string
  refresh_token: string
  token_type: string
  expires_in: number
  refresh_expires_in: number
}

export interface Profile {
  user_id: string
  height_cm: string | null
  weight_kg: string | null
  training_level: number | null
  fitness_goal: number | null
  timezone: string
  nickname: string | null
  avatar_url: string | null
  gender: number | null
  birth_year: number | null
  profile_complete: boolean
  missing_fields: string[]
}

export interface UpdateProfile {
  height_cm: string
  weight_kg: string
  training_level: 1 | 2 | 3
  fitness_goal: 1 | 2 | 3
  timezone: string
  nickname?: string | null
  avatar_url?: string | null
  gender?: 1 | 2 | 3 | null
  birth_year?: number | null
}

const storageKey = 'stronger.session'
const requestTimeout = 10000
let generation = 0
const session = shallowRef(restoreSession())
let authTail: Promise<void> = Promise.resolve()
let loginFlight: { generation: number; kind: string; promise: Promise<LoginSession> } | undefined
let refreshFlight: { generation: number; promise: Promise<LoginSession> } | undefined

function validSession(value: unknown): value is LoginSession {
  const item = value as LoginSession | undefined
  return !!item && typeof item.user_id === 'string' && !!item.user_id &&
    typeof item.access_token === 'string' && !!item.access_token &&
    typeof item.refresh_token === 'string' && !!item.refresh_token &&
    item.token_type === 'Bearer' && Number.isFinite(item.expires_in) &&
    item.expires_in > 0 && Number.isFinite(item.refresh_expires_in) && item.refresh_expires_in >= 0
}

function restoreSession(): LoginSession | undefined {
  try {
    const saved: unknown = uni.getStorageSync(storageKey)
    return validSession(saved) ? saved : undefined
  } catch { return undefined }
}

function saveSession(value: LoginSession): void {
  if (!validSession(value)) throw new Error('invalid login response')
  uni.setStorageSync(storageKey, value)
  session.value = value
}

function clearSession(): void {
  generation++
  session.value = undefined
  uni.removeStorageSync(storageKey)
}

// 与服务端业务码契约保持一致；业务逻辑只使用这些具名常量。
export const ErrorCode = {
  InvalidRequest: 100001,
  Unauthorized: 100002,
  RouteNotFound: 100003,
  MethodNotAllowed: 100004,
  DatabaseUnavailable: 100005,
  Internal: 100999,
  WechatCode: 200001,
  RefreshToken: 200002,
  UserDisabled: 200003,
  WechatUnavailable: 200004,
  WechatUnconfigured: 200005,
  UserNotFound: 300001,
  ProfileIncomplete: 300002,
  WorkoutNotFound: 400001,
  WorkoutTerminal: 400002,
  ActiveWorkoutExists: 400003,
  WorkoutExerciseNotFound: 400004,
  WorkoutSetNotFound: 400005,
  WorkoutSetConflict: 400006,
  ExerciseNotFound: 500001,
} as const

export class APIError extends Error {
  constructor(public status: number, public code: number | null, message: string, public parameter?: string, public requestId?: string) {
    super(message)
    this.name = 'APIError'
  }
}

function parseAPIError(status: number, body: unknown, requestId?: string): APIError {
  const fallback = '请求失败，请稍后重试'
  if (!body || typeof body !== 'object' || Array.isArray(body)) return new APIError(status, null, fallback, undefined, requestId)
  const data = body as { code?: unknown; message?: unknown; parameter?: unknown }
  if (typeof data.code !== 'number' || !Number.isSafeInteger(data.code)) return new APIError(status, null, fallback, undefined, requestId)
  const message = typeof data.message === 'string' && data.message.trim() ? data.message : fallback
  const parameter = typeof data.parameter === 'string' ? data.parameter : undefined
  return new APIError(status, data.code, message, parameter, requestId)
}

function responseRequestId(headers: unknown): string | undefined {
  if (!headers || typeof headers !== 'object') return undefined
  for (const [name, value] of Object.entries(headers)) {
    if (name.toLowerCase() === 'x-request-id' && typeof value === 'string' && value.trim()) return value.trim()
  }
  return undefined
}

// 所有请求都有独立超时；认证迟到结果只用于尽力撤销，不再写入会话。
function send<T>(options: UniApp.RequestOptions, token?: string, onLateSuccess?: (value: T) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    let settled = false
    const timer = setTimeout(() => {
      if (!settled) { settled = true; reject(new Error('request timeout')) }
    }, requestTimeout)
    function fail(error: unknown) {
      if (settled) return
      settled = true
      clearTimeout(timer)
      reject(error)
    }
    try {
      uni.request({
        ...options,
        url: apiBaseURL + options.url,
        timeout: requestTimeout,
        header: { ...(options.header ?? {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        success(response) {
          const success = response.statusCode >= 200 && response.statusCode < 300
          if (settled) {
            if (success) onLateSuccess?.(response.data as T)
            return
          }
          settled = true
          clearTimeout(timer)
          if (success) { resolve(response.data as T); return }
          reject(parseAPIError(response.statusCode, response.data, responseRequestId(response.header)))
        },
        fail,
      })
    } catch (error) { fail(error) }
  })
}

function revoke(refreshToken: string): Promise<void> {
  return send({ url: '/auth/logout', method: 'POST', data: { refresh_token: refreshToken } })
}

function discardLate(value: LoginSession): void {
  if (validSession(value)) void revoke(value.refresh_token).catch(() => undefined)
}

function enqueue<T>(operation: () => Promise<T>): Promise<T> {
  const promise = authTail.then(operation)
  authTail = promise.then(() => undefined, () => undefined)
  return promise
}

// 先切换代次并清除本地状态；服务端撤销仍使用该代次捕获的凭证。
function leaveSession(): () => Promise<void> {
  const previous = session.value
  const refreshing = refreshFlight?.generation === generation ? refreshFlight.promise : undefined
  clearSession()
  return async () => {
    let credential = previous?.refresh_token
    if (refreshing) {
      try { credential = (await refreshing).refresh_token } catch { /* 使用最后已知凭证尽力撤销。 */ }
    }
    if (credential) await revoke(credential)
  }
}

function login(kind: string, credentials: () => Promise<UniApp.RequestOptions>): Promise<LoginSession> {
  if (loginFlight?.generation === generation && loginFlight.kind === kind) return loginFlight.promise
  const cleanup = leaveSession()
  const current = generation
  const promise = enqueue(async () => {
    await cleanup().catch(() => undefined)
    if (current !== generation) throw new Error('session changed')
    const options = await credentials()
    if (current !== generation) throw new Error('session changed')
    const result = await send<LoginSession>(options, undefined, discardLate)
    if (current !== generation) {
      if (validSession(result)) await revoke(result.refresh_token).catch(() => undefined)
      throw new Error('session changed')
    }
    try { saveSession(result) } catch (error) { discardLate(result); throw error }
    return result
  })
  const flight = { generation: current, kind, promise }
  loginFlight = flight
  void promise.then(() => { if (loginFlight === flight) loginFlight = undefined }, () => { if (loginFlight === flight) loginFlight = undefined })
  return promise
}

function wechatCode(): Promise<string> {
  return new Promise((resolve, reject) => {
    let settled = false
    const timer = setTimeout(() => { settled = true; reject(new Error('wechat login timeout')) }, requestTimeout)
    uni.login({
      provider: 'weixin',
      success(result) {
        if (settled) return
        settled = true
        clearTimeout(timer)
        if (result.code) resolve(result.code)
        else reject(new Error('wechat login code missing'))
      },
      fail(error) {
        if (settled) return
        settled = true
        clearTimeout(timer)
        reject(error)
      },
    })
  })
}

export function wechatLogin(): Promise<LoginSession> {
  return login('wechat', async () => ({ url: '/auth/wechat/login', method: 'POST', data: { code: await wechatCode() } }))
}

export async function developmentLogin(): Promise<void> {
  await login('dev', async () => ({ url: '/auth/dev/login', method: 'POST', data: { user_id: '00000000-0000-0000-0000-000000000001' } }))
}

function refreshCurrent(): Promise<LoginSession> {
  if (refreshFlight?.generation === generation) return refreshFlight.promise
  if (!session.value) return Promise.reject(new Error('not logged in'))
  const current = generation
  const promise = send<LoginSession>({ url: '/auth/refresh', method: 'POST', data: { refresh_token: session.value.refresh_token } }, undefined, discardLate)
    .then(result => {
      if (current === generation) {
        try {
          saveSession(result)
        } catch (error) {
          // 轮换成功后旧凭证已作废，不能再用它重试。
          discardLate(result)
          clearSession()
          throw error
        }
      }
      return result
    }).catch(error => {
      if (current === generation && error instanceof APIError && (
        (error.status === 401 && error.code === ErrorCode.RefreshToken) ||
        (error.status === 403 && error.code === ErrorCode.UserDisabled)
      )) {
        clearSession()
      }
      throw error
    })
  const flight = { generation: current, promise }
  refreshFlight = flight
  void promise.then(() => { if (refreshFlight === flight) refreshFlight = undefined }, () => { if (refreshFlight === flight) refreshFlight = undefined })
  return promise
}

export async function refreshSession(): Promise<LoginSession> {
  const current = generation
  const result = await refreshCurrent()
  if (current !== generation) throw new Error('session changed')
  return result
}

export function logout(): Promise<void> {
  return enqueue(leaveSession())
}

async function request<T>(options: UniApp.RequestOptions): Promise<T> {
  const current = generation
  const token = session.value?.access_token
  try {
    const result = await send<T>(options, token)
    if (current !== generation) throw new Error('session changed')
    return result
  } catch (error) {
    if (current !== generation) throw new Error('session changed')
    if (!(error instanceof APIError) || error.status !== 401 || error.code !== ErrorCode.Unauthorized || !session.value) throw error
    // 较晚返回的旧令牌 401 直接使用已更新的凭证，避免再次轮换。
    if (session.value.access_token === token) await refreshCurrent()
    if (current !== generation) throw new Error('session changed')
    const result = await send<T>(options, session.value?.access_token)
    if (current !== generation) throw new Error('session changed')
    return result
  }
}

export function hasSession(): boolean {
  return !!session.value
}

export function getProfile(): Promise<Profile> {
  return request({ url: '/profile', method: 'GET' })
}

export function listExercises(data: ExerciseQuery = {}): Promise<ExerciseList> {
  return request({ url: '/exercises', method: 'GET', data })
}

export function getExercise(exerciseID: string): Promise<ExerciseDetail> {
  return request({ url: `/exercises/${encodeURIComponent(exerciseID)}`, method: 'GET' })
}

export function updateProfile(data: UpdateProfile): Promise<Profile> {
  return request({ url: '/profile', method: 'PUT', data })
}

export function createWorkout(): Promise<WorkoutRecord>
export function createWorkout(exercises: PlannedExercise[]): Promise<WorkoutDetail>
export function createWorkout(exercises?: PlannedExercise[]): Promise<WorkoutRecord> {
  return request({ url: '/workouts', method: 'POST', data: exercises ? { exercises } : undefined })
}

export function getWorkoutAverages(workoutID?: string): Promise<WorkoutAverages> {
  return request({ url: '/workout-averages', method: 'GET', data: workoutID ? { workout_id: workoutID } : {} })
}

export function updateWorkout(workoutID: string, data: UpdateWorkout): Promise<WorkoutRecord> {
  return request({ url: `/workouts/${encodeURIComponent(workoutID)}`, method: 'PUT', data })
}

export function getWorkoutStat(workoutID: string): Promise<WorkoutStat> {
  return request({ url: `/workouts/${encodeURIComponent(workoutID)}/stat`, method: 'GET' })
}

export function listWorkouts(data: WorkoutQuery = {}): Promise<WorkoutList> {
  return request({ url: '/workouts', method: 'GET', data })
}

export function getWorkout(workoutID: string): Promise<WorkoutDetail> {
  return request({ url: `/workouts/${encodeURIComponent(workoutID)}`, method: 'GET' })
}

export function createWorkoutExercises(workoutID: string, exerciseIDs: string[]): Promise<{ items: WorkoutExercise[] }> {
  return request({ url: `/workouts/${encodeURIComponent(workoutID)}/exercises`, method: 'POST', data: { exercise_ids: exerciseIDs } })
}

export function fillEmptyWorkout(workoutID: string, exercises: PlannedExercise[]): Promise<{ items: WorkoutExercise[] }> {
  return request({ url: `/workouts/${encodeURIComponent(workoutID)}/exercises`, method: 'POST', data: { exercises } })
}

export function updateWorkoutExerciseOrder(workoutID: string, workoutExerciseIDs: string[]): Promise<{ items: WorkoutExercise[] }> {
  return request({ url: `/workouts/${encodeURIComponent(workoutID)}/exercises/order`, method: 'PUT', data: { workout_exercise_ids: workoutExerciseIDs } })
}

export function deleteWorkoutExercise(workoutExerciseID: string): Promise<void> {
  return request({ url: `/workout-exercises/${encodeURIComponent(workoutExerciseID)}`, method: 'DELETE' })
}

export function createWorkoutSet(workoutExerciseID: string, data: CreateWorkoutSet): Promise<WorkoutSet> {
  return request({ url: `/workout-exercises/${encodeURIComponent(workoutExerciseID)}/sets`, method: 'POST', data })
}

export function updateWorkoutSet(setID: string, data: UpdateWorkoutSet): Promise<WorkoutSet> {
  return request({ url: `/workout-sets/${encodeURIComponent(setID)}`, method: 'PUT', data })
}

export function deleteWorkoutSet(setID: string): Promise<void> {
  return request({ url: `/workout-sets/${encodeURIComponent(setID)}`, method: 'DELETE' })
}

export function getWorkoutStatistics(range: '7d' | '30d'): Promise<WorkoutStatistics> {
  return request({ url: '/workout-statistics', method: 'GET', data: { range } })
}
