import { WorkoutSetStatus as SetStatus, type WorkoutExercise, type WorkoutSet, type ExerciseAverage, type Exercise, type PlannedExercise } from './api'

export type PlanItem = Exercise & { count: number; target: number; weight: string }

export function plannedExercises(items: PlanItem[]): PlannedExercise[] {
  return items.map(item => ({
    exercise_id: item.id, set_count: item.count, weight_kg: item.weight,
    ...(item.counting_mode === 3 ? { target_hold_seconds: item.target } : { target_reps: item.target }),
  }))
}

export function clock(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':')
}

export function elapsed(start: number, now: number) {
  return Math.max(0, Math.floor((now - start) / 1000))
}

export type SetTiming = { id: string; start: number; end?: number }

export function restoreTiming(set: WorkoutSet, serverTime: string, saved: SetTiming | undefined, now: number): SetTiming {
  const resting = set.status === SetStatus.Completed
  if (saved?.id === set.id && (!resting || saved.end != null)) return saved
  // 没有本机点击记录时，只在恢复时用服务器的时间差推算本机起点。
  const offset = now - Date.parse(serverTime)
  const start = Date.parse(set.started_at ?? set.ended_at!) + offset
  return resting ? { id: set.id, start, end: Date.parse(set.ended_at!) + offset } : { id: set.id, start }
}

export function duration(seconds: number) {
  return (seconds >= 60 ? Math.floor(seconds / 60) + '分' : '') +
    (seconds % 60 || !seconds ? seconds % 60 + '秒' : '')
}

// 训练快照保留动作编码，按同一规则展示计划和已完成组的重量。
export function weightLabel(code: string, weight: string) {
  if (code === 'machine_back_extension') return '额外负重'
  if (code.startsWith('machine_')) return '总配重'
  if (code.includes('dumbbell')) return '单只重量'
  return Number(weight) ? '负重' : ''
}

export function amount(mode: number, n: number, weight: string, code = '') {
  if (mode === 3) return n + ' 秒'
  const label = weightLabel(code, weight)
  const reps = (mode === 2 ? '每侧 ' : '') + n + ' 次'
  if (!label) return reps
  if (code === 'machine_back_extension' && !Number(weight)) return '自重 × ' + reps
  return label.replace('单只重量', '单只') + ' ' + Number(weight) + ' kg × ' + reps
}

export function result(ex: WorkoutExercise, s: WorkoutSet) {
  return amount(ex.counting_mode_snapshot, s.actual_hold_seconds ?? s.actual_reps ?? 0, s.weight_kg, ex.exercise_code_snapshot)
}

export function activeSets(exercises: WorkoutExercise[]) {
  return exercises.flatMap(ex => {
    const sets = ex.sets.filter(s => s.status !== SetStatus.Cancelled)
    return sets.map((set, i) => ({ ex, set, sets, number: i + 1 }))
  })
}

export function completed(exercises: WorkoutExercise[]) {
  return exercises.map(ex => {
    const sets = ex.sets.filter(s => s.status === SetStatus.Completed)
    const timed = sets.filter(s => s.actual_duration_seconds != null)
    const work = timed.reduce((sum, s) => sum + s.actual_duration_seconds!, 0)
    const factor = ex.counting_mode_snapshot === 2 ? 2 : 1
    const reps = sets.reduce((sum, s) => sum + (s.actual_reps || 0) * factor, 0)
    const hold = sets.reduce((sum, s) => sum + (s.actual_hold_seconds || 0), 0)
    const volume = sets.reduce((sum, s) => sum + Math.round(Number(s.weight_kg) * 100) *
      ex.external_load_multiplier_snapshot * (s.actual_reps || 0) * factor, 0) / 100
    return { ...ex, sets, work, reps, hold, volume, average: timed.length ? Math.round(work / timed.length) : 0 }
  }).filter(ex => ex.sets.length)
}

type Summary = ReturnType<typeof completed>

export function totals(rows: Summary) {
  const sets = rows.flatMap(ex => ex.sets).sort((a, b) => Date.parse(a.ended_at!) - Date.parse(b.ended_at!))
  const work = rows.reduce((n, ex) => n + ex.work, 0)
  const volume = Number(rows.reduce((n, ex) => n + ex.volume, 0).toFixed(2))
  // 旧记录缺少点击间隔时，才用服务端时间戳估算。
  const rest = sets.reduce((n, s, i) => {
    if (!i || !s.started_at) return n
    return n + (s.rest_before_seconds ?? elapsed(Date.parse(sets[i - 1].ended_at!), Date.parse(s.started_at)))
  }, 0)
  const timed = sets.length > 0 && sets.every(s => s.actual_duration_seconds != null)
  return { work, rest, volume, timed, total: work + rest, count: sets.length }
}

export function delta(value: number, unit: string) {
  return value ? (value > 0 ? '+' : '−') + Number(Math.abs(value).toFixed(2)) + ' ' + unit : '持平'
}

export function compare(row: Summary[number], prev?: ExerciseAverage) {
  if (!prev) return '暂无对比'
  if (row.counting_mode_snapshot === 3) return delta(row.hold - prev.hold, '秒')
  if (row.volume || prev.volume) return delta(row.volume - prev.volume, 'kg')
  return delta(row.reps - prev.reps, '次')
}

export function moveIcon(code: string) {
  const poses: Record<string, string> = {
    dumbbell_curl: 'curl', forearm_plank: 'plank', one_arm_dumbbell_row: 'row',
    glute_bridge: 'bridge', bodyweight_squat: 'squat', dumbbell_lateral_raise: 'raise',
    standard_push_up: 'push', close_grip_push_up: 'push', dumbbell_shoulder_press: 'press',
  }
  return poses[code] ? '/static/moves/' + poses[code] + '.svg' : '/static/icons/exercises.svg'
}
