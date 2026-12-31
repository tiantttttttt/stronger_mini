<template>
  <view class="chooser">
    <view class="line">
      <view>
        <view class="heading">今天练什么？</view>
        <view class="muted">按点选顺序排列，再点一次取消</view>
      </view>
      <image :src="'/static/themes/' + activeTheme.id + '-lift.jpg'" mode="aspectFit" class="mascot" />
    </view>
    <view v-if="!extra && !selected.length && !picked.length && presets.length && !search && !part && !tool" class="presets">
      <button v-for="p in presets" :key="p.name" @click="emit('select', p.ids, p)">{{ p.name }}</button>
    </view>
    <input v-model="search" class="search" placeholder="搜索动作名称" confirm-type="search" />
    <view class="line filters">
      <picker :range="parts" :value="part" @change="part = Number($event.detail.value)">{{ parts[part] }} ﹀</picker>
      <picker :range="tools" :value="tool" @change="tool = Number($event.detail.value)">{{ tools[tool] }} ﹀</picker>
    </view>
    <view v-for="item in filtered" :key="item.id" class="line exercise" :class="{ chosen: picked.includes(item.id) }">
      <button class="line choose" @click="toggle(item.id)">
        <image :src="moveIcon(item.code)" mode="aspectFit" />
        <view class="name">{{ item.name_zh }}
          <view class="muted">{{ parts[item.body_part] }} · {{ tools[item.equipment] }} · {{ amount(item.counting_mode, item.default_hold_seconds || item.default_reps || 0, '0') }}</view>
        </view>
        <text class="rank">{{ picked.indexOf(item.id) + 1 || '' }}</text>
      </button>
      <button class="info" aria-label="动作详情" @click="showDetail(item.id)">ⓘ</button>
    </view>
    <view v-if="!filtered.length" class="muted">{{ items.length ? '没有匹配的动作' : '暂无可选动作' }}</view>
    <view class="line picker-bottom">
      <button :disabled="!picked.length" @click="sorting = true">已选 {{ picked.length }} 个动作 ︿</button>
      <button class="primary" :disabled="!picked.length" @click="emit('select', picked)">{{ extra ? '添加到训练' : '设置组数' }} ›</button>
    </view>
    <view v-if="sorting" class="shade" @click="sorting = false">
      <view class="sheet" @click.stop>
        <view class="heading">调整动作顺序</view>
        <view v-for="(id, i) in picked" :key="id" class="line ordering">
          <text class="name">{{ i + 1 }}. {{ names[id] }}</text>
          <button :disabled="!i" @click="move(i, -1)">↑</button>
          <button :disabled="i === picked.length - 1" @click="move(i, 1)">↓</button>
          <button @click="toggle(id)">×</button>
        </view>
        <button class="primary" @click="sorting = false">完成</button>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Exercise } from '../../api'
import { amount, moveIcon } from '../../workout'
import { activeTheme } from '../../themes'
import { availablePresets, showDetail, type Preset } from './catalog'

const props = defineProps<{ items: Exercise[]; selected: string[]; extra: boolean }>()
const emit = defineEmits<{ (event: 'select', ids: string[], preset?: Preset): void }>()
const presets = computed(() => availablePresets(props.items))
const parts = ['全部部位', '肩部', '背部', '手臂', '胸部', '核心', '臀部', '大腿', '小腿', '足弓']
const tools = ['全部器械', '徒手', '哑铃', '弹力带', '固定器械']
const search = ref('')
const part = ref(0)
const tool = ref(0)
const picked = ref(props.selected.slice())
const sorting = ref(false)
const names = computed(() => Object.fromEntries(props.items.map(e => [e.id, e.name_zh])))
const filtered = computed(() => props.items.filter(e => (!part.value || e.body_part === part.value) &&
  (!tool.value || e.equipment === tool.value) &&
  [e.name_zh, e.name_en, e.code].some(v => v.toLowerCase().includes(search.value.trim().toLowerCase()))))

function toggle(id: string) {
  const i = picked.value.indexOf(id)
  if (i === -1) picked.value.push(id)
  else picked.value.splice(i, 1)
}

function move(i: number, by: number) {
  const list = picked.value
  list.splice(i + by, 0, list.splice(i, 1)[0])
}
</script>

<style scoped>
.chooser { padding-bottom: calc(152rpx + env(safe-area-inset-bottom)); }
.presets { display: flex; flex-wrap: wrap; gap: 12rpx; margin: 0 0 20rpx; }
.presets button { margin: 0; padding: 16rpx 22rpx; background: var(--soft); color: var(--green); border-radius: 32rpx; font-size: 25rpx; }
.mascot { width: 162rpx; height: 158rpx; border-radius: 50%; }
.search, .filters picker { padding: 20rpx 26rpx; background: #fffefa; border: 2rpx solid var(--line); border-radius: 26rpx; }
.filters { margin: 18rpx 0; font-size: 27rpx; gap: 18rpx; text-align: center; }
.filters picker { flex: 1; }
.exercise { border: 2rpx solid var(--line); background: #fffefa; border-radius: var(--radius); margin: 14rpx 0; }
.chosen { background: var(--soft); border-color: var(--green); }
.exercise .choose { flex: 1; padding: 18rpx; gap: 16rpx; text-align: left; }
.choose image { width: 90rpx; height: 86rpx; }
.name { flex: 1; font-weight: 600; }
.name .muted { font-weight: 400; font-size: 23rpx; }
.rank { width: 45rpx; height: 45rpx; border-radius: 50%; border: 2rpx solid var(--line); text-align: center; }
.chosen .rank { background: var(--green); color: white; }
.exercise .info, .ordering button { width: 80rpx; line-height: 88rpx; font-size: 38rpx; }
.picker-bottom { position: fixed; bottom: 0; left: 0; right: 0; padding: 24rpx 32rpx calc(24rpx + env(safe-area-inset-bottom)); background: var(--paper); }
.picker-bottom .primary { width: 51%; }
.picker-bottom button[disabled], .ordering button[disabled] { color: var(--muted); opacity: 1; }
.picker-bottom .primary[disabled] { background: var(--soft); }
</style>
