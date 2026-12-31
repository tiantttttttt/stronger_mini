import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

const source = readFileSync(new URL('../src/workout.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
})
const workout = {}
vm.runInNewContext(outputText, { exports: workout, require: () => ({ WorkoutSetStatus: { Completed: 3, Cancelled: 4 } }) })

function set(start, seconds) {
  return { status: 3, started_at: new Date(start * 1000).toISOString(), ended_at: new Date((start + seconds) * 1000).toISOString(),
    actual_duration_seconds: seconds, weight_kg: '5.25', actual_reps: 12 }
}
const curls = { exercise_id: 'curl', counting_mode_snapshot: 1, external_load_multiplier_snapshot: 2,
  sets: [set(10, 40), set(110, 44), { status: 1 }, { status: 4 }] }
const plank = { exercise_id: 'plank', counting_mode_snapshot: 3, external_load_multiplier_snapshot: 1,
  sets: [{ ...set(169, 30), weight_kg: '0', actual_reps: null, actual_hold_seconds: 30 }] }

test('恢复按时间戳计算，组间间隔跨动作且不包含准备及末组后时间', () => {
  assert.equal(workout.elapsed(Date.parse(curls.sets[0].started_at), 52250), 42)
  assert.equal(workout.elapsed(Date.parse(curls.sets[0].started_at), 8000), 0)
  assert.equal(workout.clock(125), '02:05')
  assert.equal(workout.activeSets([curls]).length, 3)
  const rows = workout.completed([plank, curls])
  assert.equal(rows[1].average, 42)
  assert.equal(rows[0].hold, 30)
  const totals = workout.totals(rows)
  assert.equal(totals.count, 3)
  assert.equal(totals.volume, 252)
  assert.equal(totals.work, 114)
  assert.equal(totals.rest, 75)
  assert.equal(totals.total, 189)
})

test('休息优先按两次点击的间隔，零秒有效，第一组无休息', () => {
  const sets = [{ ...set(0, 1), rest_before_seconds: 8 }, { ...set(6, 4), rest_before_seconds: 1 },
    { ...set(15, 2), rest_before_seconds: 0 }, set(20, 1)]
  const stats = workout.totals(workout.completed([{ ...curls, sets }]))
  assert.equal(stats.rest, 4)
  assert.equal(stats.total, 12)
})

test('历史均值按动作比较，每侧次数归一，快速记录不参与计时均值', () => {
  const rows = workout.completed([curls])
  const other = workout.completed([{ ...curls, counting_mode_snapshot: 2, external_load_multiplier_snapshot: 1,
    sets: [set(0, 50), { ...set(60, 0), actual_duration_seconds: null, started_at: null }] }])
  assert.equal(other[0].average, 50)
  assert.equal(other[0].reps, 48)
  assert.equal(workout.totals(other).timed, false)
  assert.equal(workout.compare(rows[0], other[0]), '持平')
  assert.equal(workout.compare(rows[0], { ...rows[0], volume: 200 }), '+52 kg')
})

test('创建训练一次提交所有组数、目标和重量，保持组不传次数', () => {
  const payload = workout.plannedExercises([
    { id: 'a', count: 3, weight: '5', counting_mode: 2, target: 12 },
    { id: 'b', count: 2, weight: '0', counting_mode: 3, target: 30 },
    { id: 'c', count: 3, weight: '0', counting_mode: 1, target: 8 },
  ])
  assert.deepEqual(JSON.parse(JSON.stringify(payload)), [
    { exercise_id: 'a', set_count: 3, weight_kg: '5', target_reps: 12 },
    { exercise_id: 'b', set_count: 2, weight_kg: '0', target_hold_seconds: 30 },
    { exercise_id: 'c', set_count: 3, weight_kg: '0', target_reps: 8 },
  ])
})

test('开始响应延迟和重进不改变本组起点，结束后重试沿用点击时间', () => {
  const row = { id: 'a', status: 2, started_at: new Date(60000).toISOString() }
  const saved = { id: 'a', start: 1000 }
  const restored = workout.restoreTiming(row, new Date(62000).toISOString(), saved, 4100)
  assert.equal(workout.elapsed(restored.start, 4100), 3)
  const stopped = { ...restored, end: 4199 }
  const retry = workout.restoreTiming(row, new Date(69000).toISOString(), stopped, 11000)
  assert.equal(workout.elapsed(retry.start, retry.end), 3)
  const rest = workout.restoreTiming({ ...row, status: 3 }, new Date(69000).toISOString(), stopped, 11000)
  assert.equal(workout.elapsed(rest.end, 11000), 6)
})

test('本机无同组记录时按服务端时间差恢复计时和休息', () => {
  const row = { ...set(10, 30), id: 'b' }
  const running = workout.restoreTiming({ ...row, status: 2 }, new Date(32000).toISOString(), { id: 'a', start: 10 }, 90000)
  assert.equal(workout.elapsed(running.start, 90000), 22)
  const rest = workout.restoreTiming(row, new Date(45000).toISOString(), undefined, 90000)
  assert.equal(workout.elapsed(rest.end, 90000), 5)
})

test('固定器械按总配重记录，罗马椅仅计算额外负重，哑铃保留单只口径', () => {
  const row = { ...curls, exercise_code_snapshot: 'machine_seated_row', external_load_multiplier_snapshot: 1,
    sets: [{ ...set(0, 20), weight_kg: '30.00', actual_reps: 10 }] }
  assert.equal(workout.weightLabel(row.exercise_code_snapshot, '0'), '总配重')
  assert.equal(workout.result(row, row.sets[0]), '总配重 30 kg × 10 次')
  assert.equal(workout.completed([row])[0].volume, 300)
  assert.equal(workout.amount(1, 10, '0', 'machine_back_extension'), '自重 × 10 次')
  assert.equal(workout.amount(1, 10, '5', 'machine_back_extension'), '额外负重 5 kg × 10 次')
  assert.equal(workout.amount(1, 10, '5', 'dumbbell_curl'), '单只 5 kg × 10 次')
  assert.equal(workout.amount(1, 10, '0', 'band_seated_row'), '10 次')
})
