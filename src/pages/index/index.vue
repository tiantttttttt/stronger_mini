<template>
  <view class="theme dashboard" :class="activeTheme.id">
    <view class="content">
      <view class="brand" :style="bar">
        <image src="/static/icons/brand.svg" mode="aspectFit" />
        <text class="wordmark">Stronger</text>
      </view>

      <view v-if="tab === 'home'">
        <view class="line welcome">
          <view class="greeting">
            <text class="title">{{ greeting }}</text>
            <image v-if="now.getHours() >= 6 && now.getHours() < 18" src="/static/icons/sun.svg" />
          </view>
          <button class="change" @click="openThemes">换主题</button>
        </view>
        <image class="art" :src="art" mode="aspectFit" :aria-label="activeTheme.name" />
        <button class="primary start" :loading="busy" :disabled="busy" @click="start">
          {{ busy ? '正在读取…' : data.active ? '继续训练' : '开始训练' }} <text v-if="!busy" class="go">→</text>
        </button>
        <view v-if="message" class="notice">{{ message }}</view>
        <button v-if="data.active" class="discard muted" :disabled="busy" @click="discard">放弃本次训练</button>
        <view class="panel week">
          <view class="line">
            <text class="heading">本周足迹</text>
            <button v-if="data.weekStats.state === 'error'" class="change" @click="loadStatistics">统计读取失败，重试</button>
            <text v-else-if="data.weekStats.state === 'loading'" class="muted">正在读取…</text>
            <text v-else class="week-total">{{ weeklyCount }} 次训练 · {{ weeklyMinutes }} 分钟</text>
          </view>
          <view class="line days">
            <view v-for="day in week" :key="day.date" class="day" :class="{today: day.today, trained: day.done}">
              <text>{{ day.label }}</text>
              <view class="paw"><view /><view /><view /><view /><view /></view>
            </view>
          </view>
        </view>
        <button class="line panel recent" @click="latest ? openHistory(latest.id) : switchTab('history')">
          <image src="/static/icons/exercises.svg" class="bell" />
          <view class="recent-label">
            <view>最近一次</view>
            <view v-if="latest" class="muted">{{ shortDate(latest.completed_at) }}</view>
          </view>
          <text v-if="latest" class="muted">{{ duration(latest) }} · {{ latest.completed_set_count }} 组</text>
          <text v-else-if="data.historyState === 'loading'" class="muted">正在读取…</text>
          <text v-else class="muted">{{ data.historyState === 'error' ? '查看记录' : '暂无训练记录' }}</text>
          <view class="arrow" />
        </button>
      </view>

      <view v-else-if="tab === 'me'">
        <view class="title">我的</view>
        <view class="companion">
          <image :src="lift" mode="aspectFill" />
          <view class="heading">{{ activeTheme.name }}</view>
          <view class="muted">我的训练搭档</view>
        </view>
        <button class="panel line recent" @click="openProfile">身体档案<view class="arrow" /></button>
        <button class="panel line recent" @click="openThemes">
          <text class="recent-label">主题设置</text>
          <text class="muted">{{ activeTheme.style }}</text>
          <view class="arrow" />
        </button>
      </view>

      <TrainingRecords v-else-if="tab === 'history' && signedIn" id="records"
        :today="today" :items="records" :total="data.historyTotal" :lift="lift"
        :state="data.historyState" :week-stats="data.weekStats"
        @retry-stats="loadStatistics" @more="loadHistory(data.historyPage + 1)" @retry="loadHistory(data.retryPage)" @open="openHistory" />

      <view v-else>
        <view class="title">{{ tab === 'history' ? '训练记录' : '动作库' }}</view>
        <view v-if="!signedIn" class="panel empty">
          <button class="change" :disabled="busy" @click="login">{{ busy ? '正在登录…' : '登录后查看' }}</button>
        </view>
        <view v-else-if="data.exerciseState !== 'ready'" class="panel empty">
          <text>{{ data.exerciseState === 'loading' ? '正在读取…' : '暂时无法读取，请稍后重试' }}</text>
          <button v-if="data.exerciseState === 'error'" class="change" @click="loadExercises()">重试</button>
        </view>
        <view v-else-if="data.exercises.length">
          <view v-for="item in data.exercises" @click="showDetail(item.id)" :key="item.id" class="panel line record">
            <text class="record-name">{{ item.name_zh }}</text>
            <text class="muted">{{ item.counting_mode === 3 ? item.default_hold_seconds + ' 秒' : (item.counting_mode === 2 ? '每侧 ' : '') + item.default_reps + ' 次' }}</text>
          </view>
        </view>
        <view v-else class="panel empty">
          <image :src="lift" mode="aspectFit" />
          <view class="heading">暂无可用动作</view>
          <text class="muted">这里只展示已审核并启用的动作</text>
        </view>
      </view>
    </view>

    <view class="tabbar">
      <button v-for="item in tabs" :key="item.id" class="tab" :class="{ active: item.id === tab }"
        @click="switchTab(item.id)">
        <image :src="'/static/icons/' + item.id + '.svg'" mode="aspectFit" />
        <text>{{ item.name }}</text>
      </button>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import {
  updateWorkout, developmentLogin, wechatLogin, getWorkoutStatistics,
  getProfile, hasSession, listExercises, listWorkouts, WorkoutStatus, type Exercise, type WorkoutStat, type WorkoutStatistics,
} from '../../api'
import { weekDates, workoutCalendar } from '../../workoutDate'
import { showDetail } from '../workout/catalog'
import { activeTheme } from '../../themes'
import { navigationStyle } from '../../navigation'
import TrainingRecords from './TrainingRecords.vue'

const bar = navigationStyle()
const tabs = [
  { id: 'home', name: '首页' }, { id: 'exercises', name: '动作库' },
  { id: 'history', name: '记录' }, { id: 'me', name: '我的' },
] as const
type Tab = typeof tabs[number]['id']
const tab = ref<Tab>('home')
const art = computed(() => '/static/themes/' + activeTheme.value.id + '.jpg')
const lift = computed(() => '/static/themes/' + activeTheme.value.id + '-lift.jpg')
const now = ref(new Date())
const busy = ref(false)
const message = ref('')
const signedIn = computed(hasSession)
type LoadState = 'ready' | 'loading' | 'error'
function emptyDashboard() {
  return {
    active: '',
    history: [] as WorkoutStat[], historyPage: 0, historyTotal: 0, retryPage: 1,
    historyState: 'ready' as LoadState,
    exercises: [] as Exercise[], exerciseState: 'ready' as LoadState,
    weekStats: { result: null as WorkoutStatistics | null, state: 'ready' as LoadState },
    calendar: undefined as ReturnType<typeof workoutCalendar> | undefined,
  }
}
const data = ref(emptyDashboard())
const latest = computed(() => data.value.history[0])
const today = computed(() => data.value.calendar?.(now.value) ?? '')
const records = computed(() => data.value.history.map(item => ({
  id: item.id, date: item.completed_at ? data.value.calendar?.(new Date(item.completed_at)) ?? '' : '',
  duration: duration(item), sets: item.completed_set_count, exercises: item.completed_exercise_count,
  reps: item.total_reps, volume: item.total_volume_kg,
})))

// 每个请求只写入发起时的页面数据，切换账号后旧请求不会覆盖新状态。
watch(signedIn, loggedIn => {
  if (loggedIn) return
  data.value = emptyDashboard()
  if (!busy.value) message.value = '请重新登录'
}, { flush: 'sync' })

const greeting = computed(() => {
  const hour = now.value.getHours()
  return hour < 6 ? '夜深了，早点休息' : hour < 12 ? '早上好，练一练' : hour < 18 ? '下午好，练一练' : '晚上好，练一练'
})

const defaultCalendar = workoutCalendar('Asia/Shanghai')
const week = computed(() => {
  const calendar = data.value.calendar ?? defaultCalendar
  return weekDates(calendar(now.value)).map(day => {
    const stats = data.value.weekStats.result?.daily.find(item => item.date === day.date)
    return { ...day, done: !!stats?.workout_count, stats }
  })
})
const weeklyCount = computed(() => week.value.reduce((sum, day) => sum + (day.stats?.workout_count ?? 0), 0))
const weeklyMinutes = computed(() => Math.round(week.value.reduce((sum, day) => sum + (day.stats?.duration_seconds ?? 0), 0) / 60))

function shortDate(value?: string) {
  if (!value) return ''
  if (!data.value.calendar) return data.value.weekStats.state === 'loading' ? '日期加载中…' : '日期暂不可用'
  const [, month, day] = data.value.calendar(new Date(value)).split('-')
  return Number(month) + '月' + Number(day) + '日'
}

function duration(item: WorkoutStat) {
  const seconds = item.duration_seconds ?? 0
  return seconds < 60 ? seconds + ' 秒' : Math.round(seconds / 60) + ' 分钟'
}

function openThemes() {
  uni.navigateTo({ url: '/pages/themes/index' })
}

function switchTab(id: Tab) {
  if (tab.value === id) return
  tab.value = id
  uni.pageScrollTo({ scrollTop: 0, duration: 0 })
  if (id === 'exercises' && !data.value.exercises.length) loadExercises()
}

async function loadExercises() {
  const page = data.value
  if (page.exerciseState === 'loading' || !signedIn.value) return
  page.exerciseState = 'loading'
  try {
    page.exercises = (await listExercises({ limit: 100 })).items
    page.exerciseState = 'ready'
  } catch {
    page.exerciseState = 'error'
  }
}

async function loadHistory(number = 1) {
  const page = data.value
  if (page.historyState === 'loading' || !signedIn.value) return
  page.historyState = 'loading'
  try {
    let result = await listWorkouts({ status: WorkoutStatus.Completed, page: number })
    if (page !== data.value) return
    // 翻页期间新增训练会使后续页整体错位，从第一页重新读取。
    const reset = number > 1 && result.total !== page.historyTotal
    if (reset) {
      number = 1
      loadStatistics()
      result = await listWorkouts({ status: WorkoutStatus.Completed, page: number })
      if (page !== data.value) return
    }
    // 已完成记录被冻结，详情返回时首条和总数都没变就保留已翻过的页。
    if (number > 1 || result.total !== page.historyTotal || result.items[0]?.id !== page.history[0]?.id) {
      page.history = number > 1 ? page.history.concat(result.items) : result.items
      page.historyTotal = result.total
      page.historyPage = result.page
    }
    page.historyState = 'ready'
    if (reset && tab.value === 'history') uni.pageScrollTo({ scrollTop: 0, duration: 0 })
  } catch {
    page.retryPage = number
    page.historyState = 'error'
  }
}

async function loadStatistics() {
  const page = data.value
  if (!signedIn.value) return
  // 刷新时替换统计对象，较早发出的请求只会写入旧对象。
  page.weekStats = { state: 'loading', result: page.weekStats.result }
  const stats = page.weekStats
  try {
    if (!page.calendar) {
      const profile = await getProfile()
      if (page !== data.value || stats !== page.weekStats) return
      page.calendar = workoutCalendar(profile.timezone || 'Asia/Shanghai')
    }
    stats.result = await getWorkoutStatistics('7d')
    stats.state = 'ready'
  } catch {
    stats.result = null
    stats.state = 'error'
  }
}

async function checkActive() {
  const page = data.value
  const list = await listWorkouts({ status: WorkoutStatus.Active, limit: 1 })
  page.active = list.items[0]?.id || ''
}

function refresh() {
  if (!signedIn.value) return
  loadHistory()
  loadStatistics()
  if (tab.value === 'exercises') loadExercises()
  checkActive().catch(() => { message.value = '训练状态读取失败，点击训练按钮重试' })
}

onShow(() => {
  now.value = new Date()
  message.value = ''
  refresh()
})

async function login() {
  if (signedIn.value) return true
  if (busy.value) return false
  busy.value = true
  try {
    if (import.meta.env.DEV) {
      const result = await uni.showModal({ title: '本地联调', content: '使用开发账号登录？', confirmText: '开发登录' })
      if (!result.confirm) return false
      await developmentLogin()
    } else {
      await wechatLogin()
    }
    refresh()
    return true
  } catch (error) {
    uni.showToast({ title: error instanceof Error ? error.message : '登录失败', icon: 'none' })
    return false
  } finally {
    busy.value = false
  }
}

async function start() {
  if (busy.value || !await login()) return
  busy.value = true
  message.value = ''
  try {
    const known = data.value.active
    await checkActive()
    if (data.value.active && known !== data.value.active) {
      message.value = '发现进行中的训练，请继续或放弃'
      return
    }
    uni.navigateTo({ url: '/pages/workout/index?id=' + data.value.active })
  } catch {
    message.value = '无法读取当前训练，请重试'
  } finally {
    busy.value = false
  }
}

async function discard() {
  const id = data.value.active
  if (!id || busy.value) return
  busy.value = true
  try {
    const { confirm } = await uni.showModal({ title: '放弃本次训练？', content: '已记录的组次将不计入训练历史。', confirmText: '放弃' })
    if (confirm) {
      await updateWorkout(id, { status: WorkoutStatus.Discarded })
      data.value.active = ''
    }
  } catch {
    message.value = '放弃失败，请重试'
  } finally {
    busy.value = false
  }
}

async function openProfile() {
  if (await login()) uni.navigateTo({ url: '/pages/workout/index?profile=1' })
}

function openHistory(id: string) {
  uni.navigateTo({ url: '/pages/workout/index?id=' + id })
}

</script>

<style>
.dashboard { padding: 0 36rpx calc(168rpx + env(safe-area-inset-bottom)); }
.dashboard .content { max-width: 560px; margin: 0 auto; }
.brand, .greeting { display: flex; align-items: center; gap: 14rpx; }
.brand { margin-bottom: 36rpx; }
.brand image { width: 76rpx; height: 68rpx; }
.wordmark { font-size: 47rpx; font-weight: 900; letter-spacing: -1.8rpx; }
.welcome { margin-bottom: 24rpx; }
.dashboard .title { font-size: 48rpx; line-height: 1.35; font-weight: var(--weight); }
.greeting image { width: 54rpx; height: 54rpx; }
.dashboard .change {
  font-size: 25rpx;
  font-weight: 600;
  padding: 11rpx 22rpx;
  border-radius: 50rpx;
  color: var(--green);
  background: var(--soft);
  border: var(--border);
}
.dashboard .discard { margin: 10rpx auto 0; padding: 12rpx 20rpx; }
.dashboard .start { margin: 24rpx 0 0; }
.start .go { font-size: 49rpx; line-height: 1; }
.notice { text-align: center; color: var(--muted); margin-top: 18rpx; font-size: 26rpx; }
.dashboard .week { margin-top: 36rpx; }
.week-total { font-size: 26rpx; font-weight: 600; }
.days { margin-top: 26rpx; }
.day {
  width: 74rpx; padding: 9rpx 0 14rpx; border-radius: 20rpx;
  display: flex; flex-direction: column; gap: 12rpx; align-items: center; font-size: 25rpx;
}
.today { background: var(--paper); font-weight: bold; }
.paw { position: relative; width: 42rpx; height: 40rpx; opacity: .23; }
.trained .paw { color: var(--accent); opacity: 1; }
.paw view { position: absolute; width: 9rpx; height: 13rpx; border-radius: 50%; background: currentColor; }
.paw view:nth-child(1) { left: 0; top: 10rpx; transform: rotate(-24deg); }
.paw view:nth-child(2) { left: 10rpx; top: 1rpx; }
.paw view:nth-child(3) { right: 10rpx; top: 1rpx; }
.paw view:nth-child(4) { right: 0; top: 10rpx; transform: rotate(24deg); }
.paw view:nth-child(5) { bottom: 0; left: 7rpx; width: 28rpx; height: 21rpx; border-radius: 55% 55% 42% 42%; }
.comic .day { border: 2rpx solid var(--ink); border-radius: 10rpx; }
.dashboard .recent { gap: 22rpx; margin-top: 22rpx; background: var(--pale); text-align: left; }
.bell { width: 56rpx; height: 56rpx; transform: rotate(-24deg); }
.recent-label { flex: 1; font-size: 31rpx; font-weight: 700; }
.companion, .record, .empty { margin-top: 28rpx; }
.dashboard .companion { padding: 32rpx 0 52rpx; text-align: center; }
.companion image { width: 340rpx; height: 340rpx; border-radius: 50%; border: var(--border); }
.companion .heading { margin: 16rpx 0 4rpx; font-size: 46rpx; }
.record-name { font-weight: 700; font-size: 32rpx; }
.record .muted { margin-top: 10rpx; }
.dashboard .empty { padding: 50rpx 22rpx; display: flex; flex-direction: column; align-items: center; gap: 16rpx; }
.empty image { width: 286rpx; height: 286rpx; border-radius: 50%; }
.tabbar {
  position: fixed; left: 0; right: 0; bottom: 0;
  display: flex; justify-content: space-around;
  padding: 10rpx 12rpx calc(10rpx + env(safe-area-inset-bottom));
  background: var(--paper); border-top: 2rpx solid var(--line);
}
.tabbar .tab {
  display: flex; flex-direction: column; align-items: center;
  width: 22%; padding: 8rpx 0; gap: 2rpx;
  font-size: 23rpx; color: var(--muted); border-radius: var(--button-radius);
}
.tab image { width: 46rpx; height: 46rpx; opacity: .62; }
.tabbar .active { color: var(--ink); font-weight: 700; background: var(--soft); }
.active image { opacity: 1; }
@media (max-height: 680px) {
  .brand, .welcome { margin-bottom: 14rpx; }
  .dashboard .week, .dashboard .recent, .days { margin-top: 16rpx; }
  .dashboard .week, .dashboard .recent { padding: 18rpx 24rpx; }
}
@media (min-height: 800px) {
  .brand { margin-bottom: 50rpx; }
  .dashboard .week, .dashboard .recent { padding: 36rpx 28rpx; }
  .dashboard .title { font-size: 52rpx; }
  .dashboard .start { min-height: 116rpx; font-size: 40rpx; }
}
</style>
