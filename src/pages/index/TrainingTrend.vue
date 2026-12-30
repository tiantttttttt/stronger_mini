<template>
  <view class="trend">
    <view class="line">
      <text class="title">训练趋势</text>
      <view class="line range">
        <button v-for="n in [7, 30]" :key="n" :class="{ chosen: days === n }"
          :disabled="loading" @click="days = n">近{{ n }}天</button>
      </view>
    </view>
    <view v-if="loading" class="hint muted">正在读取…</view>
    <view v-else-if="!stats" class="hint"><button class="change" @click="days === 7 ? emit('retry') : loadMonth()">统计读取失败，重试</button></view>
    <view v-else-if="!stats?.workout_count" class="panel hint">近 {{ days }} 天暂无训练记录</view>
    <template v-else>
      <view class="panel plot">
        <view class="line">
          <view><text class="amount">{{ value(stats) }}</text> {{ metric.unit }}</view>
          <picker :range="metrics" range-key="name" :value="index" @change="index = Number($event.detail.value)">
            <view class="change">{{ metric.name }} ﹀</view>
          </picker>
        </view>
        <view class="line chart-head">
          <text>每日{{ metric.name }}</text>
          <text class="muted">{{ selected.label }} · {{ selected.trained ? selected.value + ' ' + metric.unit : '休息' }}</text>
        </view>
        <view class="bars" :class="{ dense: days === 30 }">
          <button v-for="(bar, i) in bars" :key="bar.date" class="column" :class="{ picked: i === pick }"
            :aria-label="bar.label + ' ' + bar.value + metric.unit" @click="pick = i">
            <text v-if="days === 7 && bar.value">{{ bar.value }}</text>
            <view class="bar" :class="{ zero: !bar.value }" :style="{ height: bar.value / peak * 138 + 'rpx' }" />
            <text v-if="days === 7">{{ bar.day }}日</text>
          </button>
        </view>
        <view v-if="days === 30" class="line muted ends"><text>{{ bars[0].label }}</text><text>今天</text></view>
      </view>
      <button v-if="muscles.length" class="line expand" @click="expanded = !expanded">
        <text>主练肌肉</text><text class="muted">{{ expanded ? '收起 ⌃' : '展开 ﹀' }}</text>
      </button>
      <view v-if="expanded && muscles.length" class="panel plot">
        <view v-for="muscle in muscles" :key="muscle.code" class="line muscle">
          <text>{{ muscle.name_zh }}</text>
          <view class="track"><view :style="{ width: muscle.completed_set_count / muscles[0].completed_set_count * 100 + '%' }" /></view>
          <text>{{ muscle.completed_set_count }} 组</text>
        </view>
        <view class="muted">一组可以同时练到多块肌肉</view>
      </view>
    </template>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { getWorkoutStatistics, type WorkoutDayStat, type WorkoutStatistics } from '../../api'
import { trendDates } from '../../workoutDate'

const props = defineProps<{
  today: string; total: number
  weekStats: { result: WorkoutStatistics | null; state: 'ready' | 'loading' | 'error' }
}>()
const emit = defineEmits<{ (event: 'retry'): void }>()
const metrics = [
  { name: '训练次数', key: 'workout_count', unit: '次' },
  { name: '场次时长', key: 'duration_seconds', unit: '分钟' },
  { name: '完成组数', key: 'completed_set_count', unit: '组' },
  { name: '负重训练量', key: 'total_volume_kg', unit: 'kg' },
] as const
const index = ref(2)
const metric = computed(() => metrics[index.value])
const days = ref(7)
const pick = ref(6)
const monthStats = ref<WorkoutStatistics>()
const monthLoading = ref(false)
const stats = computed(() => days.value === 30 ? monthStats.value : props.weekStats.result)
const loading = computed(() => days.value === 30 ? monthLoading.value : props.weekStats.state === 'loading')
const expanded = ref(false)

function value(row: WorkoutStatistics | WorkoutDayStat) {
  const key = metric.value.key
  return key === 'duration_seconds' ? Number((row.duration_seconds / 60).toFixed(1)) : Number(row[key])
}

const bars = computed(() => trendDates(props.today, days.value).map(date => {
  const row = stats.value?.daily.find(item => item.date === date)
  const [, month, day] = date.split('-').map(Number)
  return { date, day, label: month + '月' + day + '日', trained: !!row?.workout_count, value: row ? value(row) : 0 }
}))
const peak = computed(() => Math.max(1, ...bars.value.map(bar => bar.value)))
const selected = computed(() => bars.value[pick.value])
const muscles = computed(() => [...(stats.value?.primary_muscles ?? [])].sort((a, b) => b.completed_set_count - a.completed_set_count))

let requestId = 0
async function loadMonth() {
  const id = ++requestId
  monthLoading.value = true
  const result = await getWorkoutStatistics('30d').catch(() => undefined)
  if (id !== requestId) return
  monthStats.value = result
  monthLoading.value = false
}

watch([days, () => props.today, () => props.total], ([count], [previous]) => {
  if (count !== previous) pick.value = count - 1
  if (count === 30) loadMonth()
})
</script>

<style>
.trend .range { background: var(--soft); border-radius: var(--button-radius); padding: 6rpx; }
.range button { padding: 13rpx 20rpx; font-size: 25rpx; border-radius: var(--button-radius); }
.range .chosen { background: var(--green); color: white; }
.trend .plot { margin-top: 28rpx; background: #fffef9; }
.trend .amount { font-size: 58rpx; font-weight: var(--weight); }
.chart-head { margin: 28rpx 0 12rpx; padding-top: 24rpx; border-top: 2rpx solid var(--line); font-size: 26rpx; }
.trend .bars { display: flex; }
.bars .column {
  flex: 1; min-width: 0; height: 230rpx; display: flex; flex-direction: column;
  align-items: center; justify-content: flex-end; gap: 8rpx; font-size: 22rpx;
}
.bars .bar { width: 54%; min-height: 6rpx; border-radius: 10rpx 10rpx 3rpx 3rpx; background: var(--green); }
.dense .column { height: 166rpx; }
.dense .bar { width: 80%; }
.bars .zero { background: var(--line); }
.picked .bar { background: var(--accent); }
.picked text { font-weight: bold; text-decoration: underline; }
.trend .ends { margin-top: 12rpx; font-size: 23rpx; }
.trend .expand { width: 100%; padding: 32rpx 0 0; font-weight: 600; }
.muscle { gap: 16rpx; font-size: 27rpx; margin-bottom: 22rpx; }
.muscle text:first-child { width: 7em; }
.track { flex: 1; background: var(--soft); }
.track, .track view { height: 14rpx; border-radius: 8rpx; }
.track view { background: var(--green); }
</style>
