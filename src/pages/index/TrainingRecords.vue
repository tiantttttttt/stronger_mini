<template>
  <view class="records">
    <button v-if="mode !== 'month'" class="return" @click="show('month')">‹　训练记录</button>
    <TrainingTrend v-if="mode === 'trend'" id="trend" :today="today" :total="total"
      :week-stats="weekStats" @retry="emit('retryStats')" />
    <view v-else-if="mode === 'all'">
      <view class="line">
        <text class="title">全部记录</text>
        <text v-if="state === 'ready'" class="muted">共 {{ total }} 场</text>
      </view>
      <button v-for="item in items" :key="item.id" class="panel record" @click="emit('open', item.id)">
        <view class="line">
          <text class="record-name">{{ item.date || '日期暂不可用' }}</text>
          <text>{{ item.duration }} · {{ item.sets }} 组</text>
        </view>
        <view class="muted">{{ item.exercises }} 个动作 · {{ item.reps }} 次 · 负重训练量 {{ item.volume }} kg</view>
      </button>
      <button v-if="state === 'ready' && hasMore" class="older" @click="emit('more')">加载更多</button>
      <view v-else-if="state === 'ready'" class="hint muted">{{ total ? '全部记录已显示' : '暂无训练记录' }}</view>
    </view>
    <view v-else>
      <view class="line">
        <text class="title">{{ today ? month + ' 月' : '训练记录' }}</text>
        <button v-if="today" class="change trend-link" @click="show('trend')">
          <image src="/static/icons/trend.svg" />趋势
        </button>
      </view>
      <view v-if="!today && weekStats.state === 'error'" class="hint">
        <button class="change" @click="emit('retryStats')">日期读取失败，重试</button>
      </view>
      <view v-else-if="!today" class="hint muted">正在读取日期…</view>
      <template v-else-if="!incomplete && (items.length || state === 'ready')">
        <view class="panel calendar">
          <text v-for="label in weekdays" :key="label" class="weekday muted">{{ label }}</text>
          <view v-for="n in grid.offset" :key="'blank' + n" />
          <button v-for="(date, i) in grid.days" :key="date" class="cell"
            :class="{ marked: trained.has(date), selected: date === selected }" :disabled="date > today"
            :aria-label="month + '月' + (i + 1) + '日' + (trained.has(date) ? ' 有训练' : '')" @click="date <= today && (selected = date)">
            <text>{{ i + 1 }}</text>
            <view v-if="trained.has(date)" class="paw"><view /><view /><view /><view /><view /></view>
          </button>
        </view>
        <view class="line daily" @click="sessions.length === 1 && emit('open', sessions[0].id)">
          <image :src="lift" mode="aspectFit" />
          <view class="day-info">
            <view class="record-name">{{ month }} 月 {{ Number(selected.slice(-2)) }} 日{{ selected === today ? ' · 今天' : '' }}</view>
            <view v-if="!sessions.length" class="muted">这天没有训练记录</view>
            <button v-for="item in sessions" :key="item.id" class="line session" @click.stop="emit('open', item.id)">
              <text>{{ item.duration }}　·　{{ item.sets }} 组</text><view class="arrow" />
            </button>
          </view>
        </view>
      </template>
      <button class="older" @click="show('all')">全部训练记录　›</button>
    </view>
    <view v-if="mode !== 'trend' && state !== 'ready'" class="hint">
      <button v-if="state === 'error'" class="change" @click="emit('retry')">记录读取失败，重试</button>
      <text v-else class="muted">正在读取…</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { WorkoutStatistics } from '../../api'
import { monthDates } from '../../workoutDate'
import TrainingTrend from './TrainingTrend.vue'

const props = defineProps<{
  today: string; lift: string; total: number; state: 'ready' | 'loading' | 'error'
  weekStats: { result: WorkoutStatistics | null; state: 'ready' | 'loading' | 'error' }
  items: { id: string; date: string; duration: string; sets?: number; exercises?: number; reps?: number; volume?: string }[]
}>()
const emit = defineEmits<{
  (event: 'open', id: string): void
  (event: 'retry' | 'more' | 'retryStats'): void
}>()

const mode = ref<'month' | 'trend' | 'all'>('month')
const weekdays = Array.from('一二三四五六日')
const month = computed(() => Number(props.today.slice(5, 7)))
const grid = computed(() => monthDates(props.today))
const selected = ref(props.today)
watch(() => props.today, date => { selected.value = date })
const trained = computed(() => new Set(props.items.map(item => item.date)))
const sessions = computed(() => props.items.filter(item => item.date === selected.value))
const hasMore = computed(() => props.items.length < props.total)
// 列表按完成时间倒序，读到上月或末页才能确认本月所有训练日。
const incomplete = computed(() => !!props.today && hasMore.value && props.items[props.items.length - 1]?.date >= grid.value.days[0])
watch(() => mode.value === 'month' && props.state === 'ready' && incomplete.value, needed => {
  if (needed) emit('more')
}, { immediate: true })

function show(next: typeof mode.value) {
  mode.value = next
  uni.pageScrollTo({ scrollTop: 0, duration: 0 })
}
</script>

<style>
.records .return, .records .older { font-size: 27rpx; color: var(--green); font-weight: 600; padding: 20rpx 0; }
.records .return { margin-bottom: 12rpx; }
.records .older { margin: 0 auto; }
.records .record { margin-top: 22rpx; text-align: left; }
.records .hint { text-align: center; margin: 36rpx auto; }
.records .trend-link { display: flex; align-items: center; gap: 12rpx; padding: 14rpx 26rpx; }
.trend-link image { width: 32rpx; height: 32rpx; }
.records .calendar {
  display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); justify-items: center;
  row-gap: 12rpx; padding: 22rpx 14rpx 26rpx; margin-top: 28rpx; background: #fffef9;
}
.weekday { padding: 4rpx 0 12rpx; }
.calendar .cell {
  display: flex; justify-content: center; align-items: center; position: relative; box-sizing: border-box;
  width: 74rpx; height: 80rpx; border-radius: 26rpx; font-size: 28rpx; color: var(--muted);
}
.calendar .cell[disabled] { color: var(--muted); background: transparent; opacity: .4; }
.calendar .marked { padding-bottom: 23rpx; background: var(--soft); font-weight: 700; color: var(--green); }
.calendar .selected { background: var(--green); color: white; }
.calendar .paw { position: absolute; bottom: 1rpx; opacity: 1; transform: scale(.61) rotate(-12deg); }
.calendar .selected .paw { color: #ffcc84; }
.records .daily { margin: 30rpx 14rpx 6rpx; gap: 24rpx; }
.daily image { width: 178rpx; height: 178rpx; border-radius: 50%; border: var(--border); mix-blend-mode: multiply; }
.day-info { flex: 1; }
.day-info .muted, .day-info .session { color: var(--muted); padding: 12rpx 0; font-size: 28rpx; }
.day-info .session + .session { border-top: 2rpx solid var(--line); }
</style>
