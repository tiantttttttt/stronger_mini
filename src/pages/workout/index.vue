<template>
  <view class="theme training" :class="activeTheme.id">
    <view class="work-content">
      <view class="work-nav" :style="bar">
        <button class="back" aria-label="返回" @click="back"><view class="arrow" /></button>{{ title }}
      </view>
      <view v-if="!loggedIn" class="notice">登录已失效，请返回首页重新登录</view>
      <view v-else-if="error" class="panel notice">
        <view>{{ error }}</view>
        <button class="link" :disabled="busy" @click="retry">重试</button>
        <button class="link" @click="leave">返回首页</button>
      </view>
      <view v-else-if="screen === 'loading'" class="notice">正在读取…</view>
      <ProfileForm id="profile" v-else-if="screen === 'profile' && profile" :profile="profile" @saved="savedProfile" />
      <ExercisePicker id="picker" v-else-if="screen === 'picker'" :items="available" :selected="selection" :extra="extra" @select="select" />
      <TrainingPlan v-else-if="screen === 'plan'" :plan="plan" :average-seconds="averageSeconds" :rest="rest" :rests="rests" :busy="busy"
        @pick="setScreen('picker')" @edit="editPlan(plan[$event])" @count="changeCount" @rest="rest = $event" @begin="begin" />
      <view v-else-if="screen === 'live' && current" class="stage">
        <view class="hero">
          <button class="queue" @click="showQueue = true">☷ 动作 {{ current.ex.exercise_order }} / {{ exercises.length }} ﹀</button>
          <view class="hero-title">{{ current.ex.exercise_name_zh_snapshot }}</view>
          <view class="muted">每组目标 · {{ targetLabel }}</view>
          <image class="live-art" :src="heroImage" mode="aspectFit" />
        </view>
        <view class="dock">
          <view class="line">
            <view class="strong">第 {{ current.number }} 组 <text class="muted">/ 共 {{ current.sets.length }} 组</text></view>
            <text v-if="historicalAverage" class="muted">历史平均 {{ historicalAverage }} 秒 / 组</text>
          </view>
          <view class="segments">
            <view v-for="(set, i) in current.sets" :key="set.id" :class="i + 1 === current.number ? 'current-group' : set.status === SetStatus.Completed ? 'done' : ''">
              {{ set.status === SetStatus.Completed ? '✓ ' + (set.actual_duration_seconds == null ? '已完成' : clock(set.actual_duration_seconds)) : '第 ' + (i + 1) + ' 组' }}
            </view>
          </view>
          <view class="counter">
            <view class="strong"><text class="dot">●</text> {{ pendingSave ? '本组待保存' : counting ? '本组计时中' : '准备开始' }}</view>
            <view class="digits">{{ clock(seconds) }}</view>
            <view class="muted">{{ current.ex.counting_mode_snapshot === 3 ? '结束时自动记录实际保持时长' : '结束时自动记录用时，休息时可修改完成数据' }}</view>
          </view>
          <button v-if="counting" class="primary stop" :loading="pendingSave && busy" :disabled="(pendingSave && busy) || seconds < 1" @click="stop">{{ pendingSave ? (busy ? '正在保存' : '重新提交本组') : '■　结束本组' }}</button>
          <button v-else class="primary run" :loading="busy" :disabled="busy" @click="run">▶　开始第 {{ current.number }} 组</button>
          <button v-if="!counting" class="secondary" :disabled="busy" @click="earlyFinish">{{ last ? '提前结束训练' : '返回首页' }}</button>
        </view>
      </view>
      <view v-else-if="screen === 'rest' && current && last" class="stage rest">
        <view class="hero">
          <view class="hero-title">歇一会儿</view>
          <image class="rest-art" :src="'/static/themes/' + activeTheme.id + '.jpg'" mode="aspectFill" />
          <view class="digits">{{ clock(seconds) }}</view>
          <view class="muted">已休息{{ rest ? ' · 计划 ' + rest + ' 秒' : '' }}</view>
        </view>
        <view class="dock">
          <view v-if="rest" class="meter"><view :style="{ width: Math.min(100, seconds * 100 / rest) + '%' }" /></view>
          <view class="line saved">
            <view class="tick">✓</view>
            <view class="grow">
              <view class="strong">{{ last.ex.exercise_name_zh_snapshot }} · 第 {{ last.number }} 组已记录</view>
              <view class="muted">
                <text v-if="last.ex.counting_mode_snapshot === 3">保持 {{ clock(last.set.actual_hold_seconds || 0) }}</text>
                <text v-else>{{ last.set.actual_duration_seconds == null ? '未计时' : '用时 ' + clock(last.set.actual_duration_seconds) }} · {{ result(last.ex, last.set) }}</text>
              </view>
            </view>
            <button v-if="last.ex.counting_mode_snapshot !== 3" class="link correct" :disabled="busy" @click="editSet(last.ex, last.set)">修改</button>
          </view>
          <view class="next-wrap">
            <view class="line next">
              <image class="thumb" :src="moveIcon(current.ex.exercise_code_snapshot)" mode="aspectFit" />
              <view class="grow"><view class="muted">下一组</view>
                <view class="strong">{{ current.ex.exercise_name_zh_snapshot }} · 第 {{ current.number }} 组</view>
                <view class="muted">{{ targetLabel }}</view>
              </view>
            </view>
          </view>
          <view class="muted note">点开始后，休息计时停止，下一组从零计时</view>
          <button class="primary run" :loading="busy" :disabled="busy" @click="run">▶　开始下一组</button>
          <button class="secondary" :disabled="busy" @click="earlyFinish">提前结束训练</button>
        </view>
      </view>
      <Report id="summary" v-else-if="screen === 'report' && workout" :workout="workout" :averages="averages" :busy="busy" @edit="editSet" @submit="submit" />
      <view v-if="loggedIn && showQueue" class="shade" @click="showQueue = false">
        <view class="sheet" @click.stop>
          <view class="heading">训练进度</view>
          <view v-for="row in queue" :key="row.id" class="line queue-item">{{ row.name }}<text>{{ row.done }} / {{ row.count }} 组</text></view>
          <button v-if="!counting" class="link" @click="addMoves">临时添加动作</button>
          <button class="primary" @click="showQueue = false">回到本组</button>
        </view>
      </view>
      <view v-if="loggedIn && editor" class="shade">
        <view class="sheet">
          <view class="heading">{{ editor.name }}</view>
          <view v-if="editor.set" class="muted note">已记录用时 {{ editor.set.actual_duration_seconds == null ? '—' : clock(editor.set.actual_duration_seconds) }}</view>
          <view v-if="editor.weightLabel" class="line field">{{ editor.weightLabel }}（kg）<input v-model="editor.weight" type="digit" class="weight" /></view>
          <view class="line field">{{ editor.mode === 3 ? '目标秒数' : editor.mode === 2 ? '每侧次数' : editor.set ? '完成次数' : '目标次数' }}
            <view class="line steps">
              <button @click="editor.value = String(Math.max(1, Number(editor.value) - 1))">−</button>
              <input class="reps" type="number" v-model="editor.value" />
              <button @click="editor.value = String(Number(editor.value) + 1)">＋</button>
            </view>
          </view>
          <view class="line actions"><button :disabled="busy" @click="editor = undefined">取消</button><button class="primary save" :disabled="busy" @click="saveEdit">保存修改</button></view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad, onShow, onHide, onUnload } from '@dcloudio/uni-app'
import {
  getProfile, hasSession, listExercises, getWorkout, listWorkouts, createWorkout, updateWorkout,
  createWorkoutExercises, fillEmptyWorkout, getWorkoutAverages, updateWorkoutSet, WorkoutSetStatus as SetStatus, WorkoutStatus,
  type Exercise, type WorkoutAverages, type WorkoutDetail, type WorkoutExercise, type WorkoutSet, type Profile,
} from '../../api'
import { activeTheme } from '../../themes'
import { navigationStyle } from '../../navigation'
import { activeSets, amount, clock, completed, elapsed, moveIcon, result, weightLabel, plannedExercises, restoreTiming, type SetTiming, type PlanItem } from '../../workout'
import type { Preset } from './catalog'
import ExercisePicker from './ExercisePicker.vue'
import ProfileForm from './ProfileForm.vue'
import TrainingPlan from './TrainingPlan.vue'
import Report from './Report.vue'

const titles = { loading: '训练', profile: '我的档案', picker: '选择动作', plan: '安排训练', live: '训练中', rest: '组间休息', report: '训练总结' }
type Screen = keyof typeof titles
const bar = navigationStyle()
const screen = ref<Screen>('loading')
const title = computed(() => titles[screen.value])
const loggedIn = computed(hasSession)
const lift = computed(() => '/static/themes/' + activeTheme.value.id + '-lift.jpg')
const profile = ref<Profile>()
const catalog = ref<Exercise[]>([])
const plan = ref<PlanItem[]>([])
const workout = ref<WorkoutDetail>()
const averages = ref<WorkoutAverages>()
const reuse = ref<ReturnType<typeof completed>>([])
const rests = [0, 30, 45, 60, 90, 120]
const rest = ref(60)
const showQueue = ref(false)
const extra = ref(false)
const busy = ref(false)
const error = ref('')
const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined
let profileOnly = false
let retry: () => void
let workoutId = ''
const exercises = computed(() => workout.value?.exercises || [])
const available = computed(() => extra.value ? catalog.value.filter(e => !exercises.value.some(ex => ex.exercise_id === e.id)) : catalog.value)
const selection = computed(() => extra.value ? [] : plan.value.map(item => item.id))
const sets = computed(() => activeSets(exercises.value))
const running = computed(() => sets.value.find(row => row.set.status === SetStatus.Running))
const current = computed(() => running.value || sets.value.find(row => row.set.status === SetStatus.Pending))
const last = computed(() => sets.value.filter(row => row.set.status === SetStatus.Completed)
  .sort((a, b) => Date.parse(b.set.ended_at!) - Date.parse(a.set.ended_at!))[0])
const timing = ref<SetTiming>()
const counting = computed(() => current.value && timing.value?.id === current.value.set.id)
const pendingSave = computed(() => counting.value && timing.value?.end != null)
const seconds = computed(() => {
  const t = timing.value
  if (!t) return 0
  if (counting.value) return elapsed(t.start, t.end ?? now.value)
  return t.end != null && t.id === last.value?.set.id ? elapsed(t.end, now.value) : 0
})
const averageSeconds = computed(() => Object.fromEntries((averages.value?.exercises ?? []).map(e => [e.exercise_id, e.average])))
const historicalAverage = computed(() => current.value && averageSeconds.value[current.value.ex.exercise_id])
const heroImage = computed(() => {
  const code = current.value?.ex.exercise_code_snapshot || ''
  const image = moveIcon(code)
  return code === 'dumbbell_curl' || image.includes('icons/') ? lift.value : image
})
const targetLabel = computed(() => {
  const row = current.value
  return row ? amount(row.ex.counting_mode_snapshot, row.set.target_hold_seconds ?? row.set.target_reps ?? 0, row.set.weight_kg, row.ex.exercise_code_snapshot) : ''
})
const queue = computed(() => exercises.value.map(ex => ({
  id: ex.id, name: ex.exercise_name_zh_snapshot, done: ex.sets.filter(s => s.status === SetStatus.Completed).length,
  count: ex.sets.filter(s => s.status !== SetStatus.Cancelled).length,
})))

function setScreen(next: Screen) {
  if (next === 'report' && screen.value !== 'report') {
    // 恢复训练时拿到的整场对比只覆盖当时已完成的组。
    if (averages.value) averages.value.plan = null
    void loadAverages(workoutId)
  }
  screen.value = next
  uni.pageScrollTo({ scrollTop: 0, duration: 0 })
}

function leave() {
  if (getCurrentPages().length > 1) uni.navigateBack()
  else uni.reLaunch({ url: '/pages/index/index' })
}

function back() {
  if (busy.value) return
  if (screen.value === 'picker' && !error.value) {
    if (extra.value) { extra.value = false; resume(); return }
    if (plan.value.length) { setScreen('plan'); return }
  }
  leave()
}

function notify(title: string) {
  uni.showToast({ title, icon: 'none' })
}

async function perform(task: () => Promise<void>) {
  if (busy.value || !loggedIn.value) return
  busy.value = true
  error.value = ''
  try {
    await task()
  } catch (e) {
    if (editor.value) notify('保存失败，请重试')
    else {
      error.value = e instanceof Error ? e.message : '请求失败，请重试'
      retry = () => perform(task)
    }
  } finally {
    busy.value = false
  }
}

async function loadCatalog() {
  if (catalog.value.length) return
  const list = await listExercises({ limit: 100 })
  catalog.value = list.items
}

let averagesRequest = 0
async function loadAverages(id = '') {
  // 从计划进入总结时，忽略晚到的旧查询。
  const request = ++averagesRequest
  const data = await getWorkoutAverages(id).catch(() => undefined)
  if (request === averagesRequest) averages.value = data
}

async function prepare() {
  void loadAverages()
  profile.value = await getProfile()
  if (profile.value.profile_complete) await loadCatalog()
  setScreen(profile.value.profile_complete ? 'picker' : 'profile')
}

function savedProfile() {
  if (profileOnly) leave()
  else perform(prepare)
}

function resume() {
  now.value = Date.now()
  if (workout.value?.status === WorkoutStatus.Discarded) { leave(); return }
  if (workout.value?.status === WorkoutStatus.Completed || (!current.value && last.value)) setScreen('report')
  else if (!current.value) setScreen('picker')
  else setScreen(!running.value && last.value ? 'rest' : 'live')
}

async function reload() {
  workout.value = await getWorkout(workoutId)
  const row = running.value || last.value
  if (row && current.value) {
    const saved = uni.getStorageSync('stronger.timer')
    timing.value = restoreTiming(row.set, workout.value.server_time, saved, Date.now())
  }
  if (!sets.value.length && workout.value.status === WorkoutStatus.Active) await loadCatalog()
  resume()
}

onLoad(query => {
  workoutId = query?.id || ''
  profileOnly = query?.profile === '1'
  perform(async () => {
    if (profileOnly) {
      profile.value = await getProfile()
      setScreen('profile')
      return
    }
    if (!workoutId) { await prepare(); return }
    const saved = uni.getStorageSync('stronger.rest')
    if (saved?.id === workoutId && rests.includes(saved.seconds)) rest.value = saved.seconds
    await reload()
    if (screen.value !== 'report') void loadAverages(workoutId)
  })
})

function stopTimer() {
  if (timer) clearInterval(timer)
}
onShow(() => {
  stopTimer()
  now.value = Date.now()
  timer = setInterval(() => {
    if (screen.value === 'live' || screen.value === 'rest') now.value = Date.now()
  }, 250)
})
onHide(stopTimer)
onUnload(stopTimer)

function select(ids: string[], preset?: Preset) {
  if (busy.value && screen.value === 'picker') return
  if (extra.value) {
    perform(async () => {
      await createWorkoutExercises(workoutId, ids)
      extra.value = false
      await reload()
    })
    return
  }
  plan.value = ids.map(id => {
    const existing = plan.value.find(item => item.id === id)
    if (existing) return existing
    const item = catalog.value.find(e => e.id === id)!
    const goal = preset?.items.find(e => e.code === item.code)
    const old = reuse.value.find(e => e.exercise_id === id)
    const prior = old?.sets[old.sets.length - 1]
    return {
      ...item, count: goal?.count ?? old?.sets.length ?? 3,
      weight: String(Number(prior?.weight_kg || 0)),
      target: goal?.target ?? prior?.target_hold_seconds ?? item.default_hold_seconds ?? prior?.actual_reps ?? item.default_reps ?? 1,
    }
  })
  setScreen('plan')
}

function addMoves() {
  showQueue.value = false
  perform(async () => {
    await loadCatalog()
    extra.value = true
    setScreen('picker')
  })
}

function changeCount(index: number, count: number) {
  plan.value[index].count = count
}

function begin() {
  const items = plannedExercises(plan.value)
  perform(async () => {
    if (workoutId && workout.value) {
      workout.value.exercises = (await fillEmptyWorkout(workoutId, items)).items
    } else {
      try {
        workout.value = await createWorkout(items)
        workoutId = workout.value.id
      } catch (e) {
        const active = await listWorkouts({ status: WorkoutStatus.Active, limit: 1 })
        if (active.items.length) throw new Error('已有进行中的训练，请返回首页继续或放弃')
        throw e
      }
    }
    try { uni.setStorageSync('stronger.rest', { id: workoutId, seconds: rest.value }) } catch { /* 不影响训练保存 */ }
    resume()
  })
}

function saveTiming(value: SetTiming) {
  timing.value = value
  try { uni.setStorageSync('stronger.timer', value) } catch { /* 本页仍可继续计时 */ }
}

function run() {
  const row = current.value
  if (!row || running.value || busy.value) return
  now.value = Date.now()
  const previous = timing.value
  const restBefore = previous?.end != null && previous.id === last.value?.set.id
    ? elapsed(previous.end, now.value) : undefined
  saveTiming({ id: row.set.id, start: now.value })
  setScreen('live')
  perform(async () => {
    if (row.set.status === SetStatus.Pending) {
      Object.assign(row.set, await updateWorkoutSet(row.set.id, {
        status: SetStatus.Running, rest_before_seconds: restBefore,
      }))
    }
    // 等待开始响应期间也能点结束，按原来的点击时间提交。
    const t = timing.value
    if (t?.end != null) await finishSet(row, elapsed(t.start, t.end))
    else resume()
  })
}

async function stop() {
  const row = current.value
  const t = timing.value
  if (!row || !t || t.id !== row.set.id || (busy.value && t.end != null)) return
  const end = t.end ?? Date.now()
  const held = elapsed(t.start, end)
  if (held < 1) return
  if (held > 86400) {
    if (!last.value) {
      notify('本组超过 24 小时，暂无已完成组，请回首页放弃本次训练')
      return
    }
    const { confirm } = await uni.showModal({
      title: '本组已超过 24 小时', content: '跳过本组，保留已完成的组次并查看总结？', confirmText: '查看总结',
    })
    if (confirm) perform(async () => {
      Object.assign(row.set, await updateWorkoutSet(row.set.id, { status: SetStatus.Cancelled }))
      setScreen('report')
    })
    return
  }
  saveTiming({ ...t, end })
  if (row.set.status === SetStatus.Running) perform(() => finishSet(row, held))
}

async function finishSet(row: ReturnType<typeof activeSets>[number], held: number) {
  const actual = row.ex.counting_mode_snapshot === 3
    ? { actual_hold_seconds: held } : { actual_reps: row.set.target_reps! }
  const updated = await updateWorkoutSet(row.set.id, {
    status: SetStatus.Completed, weight_kg: row.set.weight_kg, actual_duration_seconds: held, ...actual,
  })
  Object.assign(row.set, updated)
  resume()
}

function earlyFinish() {
  if (!last.value) { leave(); return }
  uni.showModal({
    title: '提前结束训练？', content: '只汇总已完成的组次。', confirmText: '查看总结',
    success: res => { if (res.confirm) setScreen('report') },
  })
}

function submit() {
  if (workout.value?.status === WorkoutStatus.Completed) {
    perform(async () => {
      if ((await listWorkouts({ status: WorkoutStatus.Active, limit: 1 })).items.length) {
        throw new Error('已有进行中的训练，请返回首页继续或放弃')
      }
      await loadCatalog()
      reuse.value = completed(exercises.value)
      const ids = reuse.value.map(e => e.exercise_id).filter(id => catalog.value.some(e => e.id === id))
      if (ids.length !== reuse.value.length) notify('已跳过当前不可用的动作')
      workoutId = ''
      averages.value = undefined
      void loadAverages()
      workout.value = undefined
      plan.value = []
      if (ids.length) select(ids)
      else setScreen('picker')
    })
    return
  }
  perform(async () => {
    await updateWorkout(workoutId, { status: WorkoutStatus.Completed })
    await reload()
  })
}

const editor = ref<{
  name: string; value: string; mode: number; weight: string; weightLabel: string; item?: PlanItem; set?: WorkoutSet
}>()

function editPlan(item: PlanItem) {
  editor.value = { name: item.name_zh, mode: item.counting_mode, weightLabel: weightLabel(item.code, item.weight),
    value: String(item.target), weight: item.weight, item }
}

function editSet(ex: WorkoutExercise, set: WorkoutSet) {
  editor.value = {
    name: ex.exercise_name_zh_snapshot + ' · 第 ' + (ex.sets.filter(s => s.status !== SetStatus.Cancelled).findIndex(s => s.id === set.id) + 1) + ' 组',
    mode: ex.counting_mode_snapshot, value: String(set.actual_reps), weight: String(Number(set.weight_kg)),
    weightLabel: weightLabel(ex.exercise_code_snapshot, set.weight_kg), set,
  }
}

function saveEdit() {
  const e = editor.value
  if (!e) return
  const n = Number(e.value)
  if (!Number.isInteger(n) || n < 1 || n > (e.mode === 3 ? 86400 : 999) || !/^\d+(\.\d{1,2})?$/.test(e.weight) || Number(e.weight) > 1000) {
    notify('请检查目标或重量')
    return
  }
  if (e.item) {
    e.item.target = n
    e.item.weight = e.weight
    editor.value = undefined
  } else if (e.set) {
    const set = e.set
    perform(async () => {
      const updated = await updateWorkoutSet(set.id, { status: SetStatus.Completed, correct_result: true, actual_reps: n, weight_kg: e.weight })
      Object.assign(set, updated)
      editor.value = undefined
    })
  }
}
</script>

<style>
.training { padding: 0 32rpx calc(34rpx + env(safe-area-inset-bottom)); }
.work-content { max-width: 560px; margin: auto; }
.work-nav { display: flex; align-items: center; justify-content: center; position: relative; margin-bottom: 28rpx; font-size: 34rpx; font-weight: 700; }
.work-nav .back { position: absolute; left: -18rpx; width: 84rpx; height: 84rpx; display: flex; align-items: center; justify-content: center; }
.work-nav .arrow { transform: rotate(-135deg); }
.training .strong, .training .section, .training .target { font-weight: var(--weight); }
.training .grow { flex: 1; min-width: 0; }
.training .section { font-size: 34rpx; margin: 32rpx 0 18rpx; }
.training .link { font-size: 27rpx; font-weight: 600; padding: 12rpx; color: var(--green); }
.training .notice { margin: 68rpx 0; text-align: center; }
.training .note { text-align: center; margin: 24rpx 0; font-size: 24rpx; }
.training .thumb { width: 90rpx; height: 82rpx; flex-shrink: 0; }
.training .card { background: #fffefa; border: 2rpx solid var(--line); padding: 14rpx 24rpx; }
.training.comic .card { border: var(--border); }
.training .overview { position: relative; padding: 30rpx; font-size: 26rpx; font-weight: 550; }
.overview image { position: absolute; right: 16rpx; top: 18rpx; width: 38%; height: 186rpx; border-radius: var(--radius); mix-blend-mode: multiply; }
.training .plan { display: flex; flex-direction: column; min-height: calc(100vh - 220rpx - env(safe-area-inset-bottom)); }
.training .plan-note { margin-top: auto; padding-top: 10rpx; }
.overview .plan-art { -webkit-mask-image: radial-gradient(circle, black 45%, transparent 70%); mask-image: radial-gradient(circle, black 45%, transparent 70%); }
.overview .big { font-weight: 780; font-size: 65rpx; letter-spacing: -1rpx; line-height: 1.35; margin: 8rpx 0; }
.split { display: flex; gap: 4rpx; margin: 32rpx 0 13rpx; }
.split view { height: 12rpx; border-radius: 24rpx; background: var(--green); }
.split view + view { background: #ec9639; }
.caption { font-size: 25rpx; }
.caption .rest-dot { color: #ec9639; }
.plan-row { padding: 24rpx 0; }
.plan-row + .plan-row { border-top: 2rpx solid var(--line); }
.plan-row .target { text-align: left; margin: 0 12rpx; }
.plan-row .muted { font-size: 24rpx; font-weight: 400; }
.forecast { margin: 12rpx 4rpx 0 104rpx; }
.forecast text + text { color: var(--green); font-weight: 600; }
.steps { gap: 14rpx; font-size: 28rpx; font-weight: 600; }
.steps button, .training .tick { background: var(--soft); color: var(--green); width: 67rpx; height: 67rpx; border-radius: 50%; font-size: 36rpx; line-height: 67rpx; text-align: center; }
.training button[disabled] { opacity: .52; }
.training .rest-option, .training .queue { background: var(--soft); padding: 12rpx 26rpx; color: var(--green); border-radius: var(--button-radius); font-size: 27rpx; font-weight: 600; }
.stage { min-height: calc(100vh - 215rpx - env(safe-area-inset-bottom)); display: flex; flex-direction: column; }
.hero { text-align: center; }
.hero .queue { display: inline-block; }
.hero-title { font-size: 54rpx; letter-spacing: -1rpx; margin: 18rpx 0 4rpx; font-weight: var(--weight); }
.hero image { display: block; margin: 14rpx auto; height: min(385rpx, 24vh); width: min(385rpx, 24vh); border-radius: var(--radius); mix-blend-mode: multiply; }
.hero .rest-art { width: 490rpx; margin-top: 30rpx; height: min(330rpx, 22vh); }
.minimal .hero .live-art, .watercolor .hero image { -webkit-mask-image: radial-gradient(ellipse, black 49%, transparent 72%); mask-image: radial-gradient(ellipse, black 49%, transparent 72%); }
.dock { margin: 20rpx -32rpx calc(-34rpx - env(safe-area-inset-bottom)); padding: 36rpx 42rpx calc(24rpx + env(safe-area-inset-bottom)); background: #fffefa; border-radius: 54rpx 54rpx 0 0; border-top: 2rpx solid var(--line); flex: 1; display: flex; flex-direction: column; gap: 18rpx; box-shadow: 0 -8rpx 52rpx #724c1c08; }
.comic .dock { border-radius: 22rpx 22rpx 0 0; border-top: var(--border); }
.digits { font-size: 108rpx; font-weight: 760; line-height: 1.18; letter-spacing: -3rpx; font-variant-numeric: tabular-nums; }
.counter, .next-wrap { display: flex; flex-direction: column; flex: 1; justify-content: center; }
.counter { text-align: center; gap: 8rpx; min-height: 260rpx; }
.counter .muted { font-size: 23rpx; }
.dot { color: #ef963e; font-size: 22rpx; }
.segments { display: flex; flex-wrap: wrap; gap: 12rpx; }
.segments view { flex: 1; min-width: 130rpx; background: #f6f4ee; border-radius: 20rpx; font-size: 26rpx; padding: 16rpx 0; color: var(--muted); font-weight: 600; text-align: center; }
.segments .current-group { background: var(--green); color: #fff; }
.segments .done { background: var(--soft); color: var(--green); }
.training .secondary { color: var(--muted); font-size: 27rpx; padding: 10rpx; }
.meter { background: var(--soft); height: 12rpx; border-radius: 12rpx; margin: 6rpx 0 10rpx; }
.meter view { height: 100%; background: var(--green); border-radius: inherit; transition: width .2s; }
.saved { gap: 18rpx; padding: 14rpx 0 12rpx 12rpx; }
.saved .muted { margin-top: 5rpx; font-size: 25rpx; }
.saved .link { text-decoration: underline; min-width: 86rpx; }
.next { background: #f3f7ed; border-radius: 28rpx; padding: 22rpx 24rpx; gap: 16rpx; }
.comic .next { background: var(--soft); }
.next .strong { margin: 3rpx 0; font-size: 32rpx; }
.rest .note { margin: 14rpx 0 4rpx; }
.training .shade { position: fixed; inset: 0; background: rgba(12,49,35,.38); display: flex; flex-direction: column; justify-content: flex-end; z-index: 8; }
.training .sheet { background: var(--paper); border-radius: 48rpx 48rpx 0 0; padding: 42rpx 34rpx calc(36rpx + env(safe-area-inset-bottom)); max-height: 75vh; overflow-y: auto; }
.sheet .heading { text-align: center; margin-bottom: 24rpx; }
.sheet .queue-item, .sheet .field { min-height: 106rpx; border-bottom: 1px dashed var(--line); }
.sheet input { background: var(--soft); width: 142rpx; font-size: 35rpx; font-weight: 650; text-align: center; border-radius: 18rpx; height: 74rpx; }
.actions, .sheet .primary { margin-top: 24rpx; }
.actions button { width: 45%; }
.actions .primary { width: 52%; margin-top: 0; }
@media(max-height: 710px) {
  .hero image, .hero .rest-art { height: 17vh; margin: 8rpx auto; }
  .hero-title { font-size: 44rpx; margin-top: 5rpx; }
  .dock { padding-top: 24rpx; gap: 12rpx; }
  .digits { font-size: 90rpx; }
  .counter { min-height: 208rpx; }
}
</style>
