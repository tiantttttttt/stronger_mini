<template>
  <view class="report">
    <view class="panel overview">
      <image :src="'/static/themes/' + activeTheme.id + '.jpg'" mode="aspectFill" />
      <view class="strong">{{ frozen ? '训练完成' : '本次训练' }}</view>
      <view class="big">{{ clock(stats.timed ? stats.total : workout.duration_seconds || 0) }}</view>
      <view>{{ rows.length }} 个动作 · {{ stats.count }} 组</view>
      <view v-if="stats.timed" class="split">
        <view :style="{ flex: stats.work }" /><view :style="{ flex: stats.rest }" />
      </view>
      <view v-if="stats.timed" class="line caption">
        <text>● 动作 {{ duration(stats.work) }}</text><text><text class="rest-dot">●</text> 休息 {{ duration(stats.rest) }}</text>
      </view>
      <view v-else class="muted">场次时长 · 缺少逐组计时</view>
    </view>
    <view v-if="frozen" class="muted note">场次共 {{ duration(workout.duration_seconds || 0) }}，包含准备及确认时间</view>
    <view class="section">{{ old ? '与同计划历史平均对比 · ' + old.count + ' 场' : '训练概览' }}</view>
    <view class="panel card line stats">
      <view>
        <view class="number">{{ metric.current }} {{ metric.unit }}</view>
        <view class="muted">{{ metric.label }} {{ old ? delta(metric.current - metric.previous, metric.unit) : '' }}</view>
      </view>
      <view>
        <view class="number">{{ stats.timed ? clock(stats.total) : '—' }}</view>
        <view class="muted">训练用时 {{ stats.timed && old && old.total != null ? delta(stats.total - old.total, '秒') : '' }}</view>
      </view>
    </view>
    <view class="muted note">{{ averages?.exercises.length ? '动作明细与该动作的历史平均对比' : '暂无历史平均可对比' }}</view>
    <view class="line section">动作明细<text class="muted">点开看每组</text></view>
    <view v-if="rows.length" class="panel card">
      <view v-for="row in entries" :key="row.id" class="report-row">
        <button class="line item" @click="toggle(row.id)">
          <image class="thumb" :src="moveIcon(row.exercise_code_snapshot)" mode="aspectFit" />
          <view class="grow">{{ row.exercise_name_zh_snapshot }}
            <view class="muted">{{ row.sets.length }} 组 {{ row.average ? '· 平均 ' + row.average + ' 秒 / 组' : '' }}</view>
          </view>
          <text class="change-value">{{ row.change }} {{ expanded.includes(row.id) ? '⌃' : '⌄' }}</text>
        </button>
        <view v-if="expanded.includes(row.id)" class="details">
          <view v-for="(set, i) in row.sets" :key="set.id" class="line">
            <text>第 {{ i + 1 }} 组</text>
            <text class="strong">{{ row.counting_mode_snapshot === 3 && set.actual_duration_seconds === set.actual_hold_seconds ? '保持' : result(row, set) }}</text>
            <text>{{ set.actual_duration_seconds == null ? '未计时' : clock(set.actual_duration_seconds) }}</text>
            <button v-if="!frozen && row.counting_mode_snapshot !== 3" class="link" @click="emit('edit', row, set)">修改</button>
          </view>
          <view class="line">{{ row.metric }}<text class="strong">{{ row.values }}</text></view>
          <view v-if="row.average" class="line">平均每组用时<text>{{ row.before ? row.before + ' 秒 → ' : '' }}{{ row.average }} 秒</text></view>
          <view v-if="row.forecast">{{ row.before ? '按历史均值' : '按本次用时' }}估算，{{ row.sets.length }} 组约需 {{ duration(row.forecast * row.sets.length) }}，不含休息</view>
        </view>
      </view>
    </view>
    <view class="muted note">{{ frozen ? '用时用于安排训练，不按快慢判断进步' : '可修改次数和重量，完成训练后记录将锁定' }}</view>
    <button class="primary" :disabled="busy" @click="emit('submit')">{{ frozen ? '复用本次训练安排  ›' : '完成训练' }}</button>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { WorkoutStatus, type WorkoutAverages, type WorkoutDetail, type WorkoutExercise, type WorkoutSet } from '../../api'
import { clock, duration, result, completed, compare, totals, delta, moveIcon } from '../../workout'
import { activeTheme } from '../../themes'

const props = defineProps<{ workout: WorkoutDetail; averages?: WorkoutAverages; busy: boolean }>()
const emit = defineEmits<{ (event: 'edit', ex: WorkoutExercise, set: WorkoutSet): void; (event: 'submit'): void }>()
const frozen = computed(() => props.workout.status === WorkoutStatus.Completed)
const rows = computed(() => completed(props.workout.exercises))
const stats = computed(() => totals(rows.value))
const old = computed(() => props.averages?.plan)
const metric = computed(() => {
  const volume = Number(props.workout.total_volume_kg ?? stats.value.volume)
  if (volume || old.value?.volume) {
    return { current: volume, previous: old.value?.volume ?? 0, unit: 'kg', label: '负重训练量' }
  }
  const hold = rows.value.length > 0 && rows.value.every(e => e.counting_mode_snapshot === 3)
  const key = hold ? 'hold' : 'reps'
  const current = rows.value.reduce((n, e) => n + e[key], 0)
  return { current, previous: old.value?.[key] ?? 0, unit: hold ? '秒' : '次', label: hold ? '保持时长' : '总次数' }
})
const expanded = ref([rows.value[frozen.value ? 0 : rows.value.length - 1]?.id])
const entries = computed(() => rows.value.map(row => {
  const prev = props.averages?.exercises.find(e => e.exercise_id === row.exercise_id)
  const key = row.counting_mode_snapshot === 3 ? 'hold' : row.volume || prev?.volume ? 'volume' : 'reps'
  const [metric, unit] = { hold: ['保持时长', ' 秒'], volume: ['负重训练量', ' kg'], reps: ['总次数', ' 次'] }[key]
  const values = (prev ? prev[key] + unit + ' → ' : '') + row[key] + unit
  const forecast = prev?.average || row.average
  return { ...row, forecast, change: compare(row, prev), before: prev?.average, metric, values }
}))

function toggle(id: string) {
  expanded.value = expanded.value.includes(id) ? expanded.value.filter(v => v !== id) : [...expanded.value, id]
}
</script>

<style scoped>
.report .stats > view { width: 50%; text-align: center; }
.stats > view + view { border-left: 2rpx dashed var(--line); }
.number { font-size: 42rpx; font-weight: 700; }
.report-row + .report-row { border-top: 1px solid var(--line); }
.report-row .item { width: 100%; gap: 12rpx; text-align: left; padding: 22rpx 0; font-weight: 650; }
.report-row .muted { font-weight: 400; font-size: 24rpx; }
.change-value { font-size: 26rpx; color: var(--green); }
.details { font-size: 25rpx; color: var(--muted); border-top: 1px dashed var(--line); padding: 14rpx 0; }
.details .line { min-height: 60rpx; gap: 10rpx; flex-wrap: wrap; }
.details .strong { color: var(--ink); }
</style>
