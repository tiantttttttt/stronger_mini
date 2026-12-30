<template>
  <view class="profile">
    <view class="heading">身体档案</view>
    <view v-if="!profile.profile_complete" class="muted">开始训练前，请补齐以下信息</view>
    <view class="panel fields">
      <label class="line">身高（cm）<input v-model="height" type="digit" placeholder="80–250" /></label>
      <label class="line">体重（kg）<input v-model="weight" type="digit" placeholder="20–400" /></label>
      <picker :range="levels" :value="level" @change="level = Number($event.detail.value)">
        <view class="line">训练水平<text>{{ levels[level] }}  ›</text></view>
      </picker>
      <picker :range="goals" :value="goal" @change="goal = Number($event.detail.value)">
        <view class="line">训练目标<text>{{ goals[goal] }}  ›</text></view>
      </picker>
    </view>
    <button class="primary" :disabled="saving" @click="save">保存档案</button>
  </view>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { updateProfile, type Profile } from '../../api'

const props = defineProps<{ profile: Profile }>()
const emit = defineEmits<{ (event: 'saved'): void }>()
const height = ref(props.profile.height_cm || '')
const weight = ref(props.profile.weight_kg || '')
const levels = ['请选择', '初学', '有基础', '进阶']
const goals = ['请选择', '减脂', '增肌', '综合健身']
const level = ref(props.profile.training_level || 0)
const goal = ref(props.profile.fitness_goal || 0)
const saving = ref(false)

async function save() {
  if (saving.value) return
  if (!level.value || !goal.value || !(+height.value >= 80 && +height.value <= 250 && +weight.value >= 20 && +weight.value <= 400)) {
    uni.showToast({ title: '请检查身高、体重和选项', icon: 'none' })
    return
  }
  saving.value = true
  try {
    await updateProfile({
      height_cm: height.value, weight_kg: weight.value, training_level: level.value as 1 | 2 | 3,
      fitness_goal: goal.value as 1 | 2 | 3, timezone: props.profile.timezone || 'Asia/Shanghai',
    })
    emit('saved')
  } catch {
    uni.showToast({ title: '档案保存失败，请检查输入', icon: 'none' })
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.profile { padding: 32rpx 0; }
.fields { margin: 40rpx 0; }
.fields .line { min-height: 106rpx; border-bottom: 1px solid var(--line); }
.fields input { text-align: right; width: 45%; }
</style>
