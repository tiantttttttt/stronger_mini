<template>
  <view class="plan">
    <view class="panel overview">
      <image class="plan-art" :src="lift" mode="aspectFit" />
      <view class="strong">◷ 预计总用时</view>
      <view class="big">{{ duration(estimate.work + estimate.rest) }}</view>
      <view>{{ plan.length }} 个动作 · {{ estimate.count }} 组 · {{ estimate.count - 1 }} 次休息</view>
      <view class="split"><view :style="{ flex: estimate.work }" /><view :style="{ flex: estimate.rest }" /></view>
      <view class="line caption"><text>● 动作 {{ duration(estimate.work) }}</text><text><text class="rest-dot">●</text> 休息 {{ duration(estimate.rest) }}</text></view>
    </view>
    <view class="line section">今天练什么？<button class="link pick" :disabled="busy" @click="emit('pick')">☷ 选动作</button></view>
    <view class="panel card">
      <view v-for="(item, index) in plan" :key="item.id" class="plan-row">
        <view class="line">
          <image class="thumb" :src="moveIcon(item.code)" mode="aspectFit" />
          <button class="grow target" :disabled="busy" @click="emit('edit', index)">{{ item.name_zh }}
            <view class="muted">{{ amount(item.counting_mode, item.target, item.weight, item.equipment === 2) }} ›</view>
          </button>
          <view class="line steps">
            <button class="minus" :disabled="busy || item.count <= 1" @click="emit('count', index, item.count - 1)">−</button>
            <text>{{ item.count }} 组</text>
            <button class="plus" :disabled="busy || item.count >= 9" @click="emit('count', index, item.count + 1)">＋</button>
          </view>
        </view>
        <view class="line muted forecast">
          <text>{{ averageSeconds[item.id] ? '历史平均' : '参考用时' }} {{ predicted(item) }} 秒 / 组</text>
          <text>约 {{ duration(predicted(item) * item.count) }}</text>
        </view>
      </view>
    </view>
    <view class="line section">组间休息
      <picker class="rest-option" :range="rests" :value="rests.indexOf(rest)" :disabled="busy" @change="emit('rest', rests[Number($event.detail.value)])">{{ rest }} 秒 ﹀</picker>
    </view>
    <view class="muted note plan-note">点击动作设置目标，最后一组后不计休息</view>
    <button class="primary begin" :loading="busy" :disabled="busy" @click="emit('begin')">▶　开始训练</button>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { amount, duration, moveIcon, type PlanItem } from '../../workout'
import { activeTheme } from '../../themes'

const props = defineProps<{ plan: PlanItem[]; averageSeconds: Record<string, number>; rest: number; rests: number[]; busy: boolean }>()
const emit = defineEmits<{
  (event: 'begin' | 'pick'): void
  (event: 'edit', index: number): void
  (event: 'count', index: number, count: number): void
  (event: 'rest', seconds: number): void
}>()
const lift = computed(() => '/static/themes/' + activeTheme.value.id + '-lift.jpg')
const estimate = computed(() => {
  const count = props.plan.reduce((n, e) => n + e.count, 0)
  const work = props.plan.reduce((n, e) => n + e.count * predicted(e), 0)
  return { work, count, rest: Math.max(0, count - 1) * props.rest }
})

function predicted(e: PlanItem) {
  return props.averageSeconds[e.id] || (e.counting_mode === 3 ? e.target : 30)
}
</script>
