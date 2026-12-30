import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'
import * as vue from 'vue'

function loadAPI(respond) {
  const source = readFileSync(new URL('../src/api.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  })
  const exports = {}
  vm.runInNewContext(outputText, { exports, require: () => vue, setTimeout, clearTimeout, uni: { request: respond, getStorageSync: () => undefined, setStorageSync: () => {}, removeStorageSync: () => {} } })
  return exports
}

test('创建、更新与统计使用资源接口并保留鉴权', async () => {
  const calls = []
  const api = loadAPI((options) => {
    calls.push(options)
    options.success({
      statusCode: 200,
      data: calls.length === 1 ? { user_id: 'user', access_token: 'test-token', refresh_token: 'refresh-token', token_type: 'Bearer', expires_in: 3600, refresh_expires_in: 2592000 } : { id: 'workout-id', status: 2 },
    })
  })
  await api.developmentLogin()
  await api.createWorkout()
  await api.updateWorkout('workout-id', { status: 2 })
  await api.getWorkoutStat('workout-id')
  assert.deepEqual(calls.map(({ url, method }) => [url, method]), [
    ['http://127.0.0.1:8080/api/v1/auth/dev/login', 'POST'],
    ['http://127.0.0.1:8080/api/v1/workouts', 'POST'],
    ['http://127.0.0.1:8080/api/v1/workouts/workout-id', 'PUT'],
    ['http://127.0.0.1:8080/api/v1/workouts/workout-id/stat', 'GET'],
  ])
  assert.deepEqual(JSON.parse(JSON.stringify(calls[2].data)), { status: 2 })
  for (const call of calls.slice(1)) {
    assert.equal(call.header.Authorization, 'Bearer test-token')
  }
})

test('更新失败向调用方返回错误', async () => {
  const api = loadAPI((options) => options.success({ statusCode: 409, data: { code: 400002, message: '当前训练状态不允许此操作' } }))
  await assert.rejects(api.updateWorkout('workout-id', { status: 2 }), error => error.status === 409 && error.code === api.ErrorCode.WorkoutTerminal && error.message === '当前训练状态不允许此操作')
})

test('动作目录复用会话请求并传递筛选分页参数', async () => {
  const calls = []
  const api = loadAPI(options => {
    calls.push(options)
    options.success({ statusCode: 200, data: calls.length === 1
      ? { user_id: 'user', access_token: 'catalog-token', refresh_token: 'refresh', token_type: 'Bearer', expires_in: 3600, refresh_expires_in: 2592000 }
      : { items: [], total: 0, page: 2, limit: 10 } })
  })
  await api.developmentLogin()
  const query = { keyword: '哑铃', body_part: 3, equipment: 2, page: 2, limit: 10 }
  const result = await api.listExercises(query)
  await api.getExercise('exercise-id')
  assert.equal(calls[1].url, 'http://127.0.0.1:8080/api/v1/exercises')
  assert.equal(calls[1].method, 'GET')
  assert.deepEqual(calls[1].data, query)
  assert.deepEqual(result.items, [])
  assert.equal(calls[2].url, 'http://127.0.0.1:8080/api/v1/exercises/exercise-id')
  for (const call of calls.slice(1)) assert.equal(call.header.Authorization, 'Bearer catalog-token')
})

test('未开放动作错误保留业务码和请求 ID，不触发刷新', async () => {
  let calls = 0
  const api = loadAPI(options => {
    calls++
    options.success({ statusCode: 404, data: { code: 500001, message: '动作不存在或未开放' }, header: { 'X-Request-ID': 'catalog-request' } })
  })
  await assert.rejects(api.getExercise('missing'), error => error.status === 404 && error.code === api.ErrorCode.ExerciseNotFound && error.requestId === 'catalog-request')
  assert.equal(calls, 1)
})

test('统计失败可单独重试，不重新发送更新', async () => {
  const methods = []
  let reads = 0
  const api = loadAPI((options) => {
    methods.push(options.method)
    if (options.method === 'GET' && reads++ === 0) {
      options.success({ statusCode: 500, data: { code: 100999, message: '服务暂时不可用，请稍后重试' } })
      return
    }
    options.success({ statusCode: 200, data: { id: 'workout-id', status: 2 } })
  })
  await api.updateWorkout('workout-id', { status: 2 })
  await assert.rejects(api.getWorkoutStat('workout-id'), error => error.status === 500 && error.code === api.ErrorCode.Internal)
  await api.getWorkoutStat('workout-id')
  assert.deepEqual(methods, ['PUT', 'GET', 'GET'])
})

test('网络失败不会由 API 层自动重放写入', async () => {
  let requests = 0
  const api = loadAPI((options) => {
    requests++
    options.fail(new Error('network unavailable'))
  })
  await assert.rejects(api.createWorkout(), /network unavailable/)
  assert.equal(requests, 1)
})

test('错误保留 HTTP 状态、数字业务码、公开提示和参数名', async () => {
  const api = loadAPI(options => options.success({ statusCode: 400, data: { code: 100001, message: '请求参数错误', parameter: 'id' } }))
  await assert.rejects(api.getProfile(), error => error instanceof api.APIError && error.status === 400 && error.code === api.ErrorCode.InvalidRequest && error.message === '请求参数错误' && error.parameter === 'id')
})

test('网关和非法错误响应使用本地提示，不冒充服务端业务码', async () => {
  for (const body of ['<html>secret upstream</html>', '', null, [], {}, 12, { code: '100002', message: 'legacy secret' }, { code: 100001.5 }, { code: NaN }]) {
    const api = loadAPI(options => options.success({ statusCode: 502, data: body }))
    await assert.rejects(api.getProfile(), error => error.status === 502 && error.code === null && error.message === '请求失败，请稍后重试' && error.parameter === undefined)
  }
})

test('未知数字码原样保留，缺失提示时安全兜底', async () => {
  const api = loadAPI(options => options.success({ statusCode: 409, data: { code: 990001, message: '新业务限制', parameter: 12 } }))
  await assert.rejects(api.getProfile(), error => error.code === 990001 && error.message === '新业务限制' && error.parameter === undefined)
  const fallback = loadAPI(options => options.success({ statusCode: 400, data: { code: 990002 } }))
  await assert.rejects(fallback.getProfile(), error => error.code === 990002 && error.message === '请求失败，请稍后重试')
})

test('错误从响应头读取请求 ID，支持大小写和非 JSON 兜底', async () => {
  for (const name of ['X-Request-ID', 'x-request-id', 'X-REQUEST-id']) {
    for (const data of [{ code: 100001, message: '请求参数错误' }, '<html>gateway</html>']) {
      const api = loadAPI(options => options.success({ statusCode: 400, data, header: { [name]: 'server-request' } }))
      await assert.rejects(api.getProfile(), error => error.requestId === 'server-request' && error instanceof api.APIError)
    }
  }
  for (const header of [undefined, {}, { 'X-Request-ID': '' }, { 'X-Request-ID': 123 }]) {
    const api = loadAPI(options => options.success({ statusCode: 502, data: '', header }))
    await assert.rejects(api.getProfile(), error => error.requestId === undefined)
  }
  const offline = loadAPI(options => options.fail(new Error('offline')))
  await assert.rejects(offline.getProfile(), error => error.message === 'offline' && error.requestId === undefined)
})

test('训练浅层资源路径、数字枚举和删除响应保持统一契约', async () => {
  const calls = []
  const api = loadAPI(options => {
    calls.push(options)
    options.success({ statusCode: options.method === 'DELETE' ? 204 : 200, data: {} })
  })
  assert.deepEqual({ ...api.WorkoutStatus }, { Active: 1, Completed: 2, Discarded: 3 })
  assert.deepEqual({ ...api.WorkoutSetStatus }, { Pending: 1, Running: 2, Completed: 3, Cancelled: 4 })
  await api.listWorkouts({ status: api.WorkoutStatus.Active, page: 2, limit: 10 })
  await api.getWorkout('workout')
  await api.createWorkoutExercises('workout', ['exercise'])
  await api.updateWorkoutExerciseOrder('workout', ['item'])
  await api.createWorkoutSet('item', { client_request_id: 'request', target_reps: 12, weight_kg: '5.00' })
  await api.updateWorkoutSet('set', { status: api.WorkoutSetStatus.Running })
  await api.updateWorkoutSet('set', { status: api.WorkoutSetStatus.Completed, actual_reps: 12, weight_kg: '5.00', rpe: '8.0' })
  await api.updateWorkoutSet('set', { status: api.WorkoutSetStatus.Cancelled })
  await api.deleteWorkoutSet('set')
  await api.deleteWorkoutExercise('item')
  await api.getWorkoutStatistics('30d')
  const prefix = 'http://127.0.0.1:8080/api/v1'
  assert.deepEqual(calls.map(({ method, url }) => [method, url.slice(prefix.length)]), [
    ['GET', '/workouts'], ['GET', '/workouts/workout'],
    ['POST', '/workouts/workout/exercises'], ['PUT', '/workouts/workout/exercises/order'],
    ['POST', '/workout-exercises/item/sets'],
    ['PUT', '/workout-sets/set'], ['PUT', '/workout-sets/set'], ['PUT', '/workout-sets/set'],
    ['DELETE', '/workout-sets/set'], ['DELETE', '/workout-exercises/item'],
    ['GET', '/workout-statistics'],
  ])
  assert.deepEqual(calls[0].data, { status: 1, page: 2, limit: 10 })
  assert.deepEqual(JSON.parse(JSON.stringify(calls[2].data)), { exercise_ids: ['exercise'] })
  assert.deepEqual(JSON.parse(JSON.stringify(calls[3].data)), { workout_exercise_ids: ['item'] })
  assert.deepEqual(calls[5].data, { status: 2 })
  assert.deepEqual(calls[6].data, { status: 3, actual_reps: 12, weight_kg: '5.00', rpe: '8.0' })
  assert.deepEqual(JSON.parse(JSON.stringify(calls[10].data)), { range: '30d' })
})

test('训练操作错误保留专用业务码且不会重放网络失败的写入', async () => {
  const api = loadAPI(options => options.success({ statusCode: 409, data: { code: 400003, message: '已有进行中的训练' } }))
  await assert.rejects(api.createWorkout(), error => error.code === api.ErrorCode.ActiveWorkoutExists)
  let calls = 0
  const failed = loadAPI(options => { calls++; options.fail(new Error('network unavailable')) })
  await assert.rejects(failed.updateWorkoutSet('set', { status: 3, actual_reps: 12, weight_kg: '0' }), /network unavailable/)
  assert.equal(calls, 1)
})

test('完整计划只发送一次，历史平均值按当前场次查询', async () => {
  const calls = []
  const api = loadAPI(options => {
    calls.push(options)
    options.success({ statusCode: 200, data: calls.length === 1
      ? { user_id: 'u', access_token: 'test', refresh_token: 'refresh', token_type: 'Bearer', expires_in: 3600, refresh_expires_in: 2592000 }
      : { exercises: [] } })
  })
  await api.developmentLogin()
  const exercises = [{ exercise_id: 'curl', set_count: 3, weight_kg: '5', target_reps: 10 }]
  await api.createWorkout(exercises)
  assert.equal(calls.length, 2)
  assert.equal(calls[1].method, 'POST')
  assert.deepEqual(JSON.parse(JSON.stringify(calls[1].data)), { exercises })
  await api.getWorkoutAverages('current')
  assert.ok(calls[2].url.endsWith('/workout-averages'))
  assert.equal(calls[2].data.workout_id, 'current')
})
