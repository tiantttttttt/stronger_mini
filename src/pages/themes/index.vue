<template>
  <view class="theme picker-page" :class="preview.id">
    <view class="picker-bar" :style="bar">
      <button class="back" aria-label="返回" @click="back"><view class="arrow" /></button>
      <text>主题设置</text>
    </view>

    <view class="picker-content">
      <view class="line">
        <text class="title">{{ preview.name }}</text>
        <text class="muted">{{ preview.style }} · 预览</text>
      </view>
      <image class="art" :src="'/static/themes/' + preview.id + '.jpg'" mode="aspectFit" />
      <view class="panel sample">
        <image :src="'/static/themes/' + preview.id + '-lift.jpg'" class="lift" mode="aspectFill" />
        <view>
          <view class="heading">哑铃弯举</view>
          <text class="muted">第 3 组 · 单只 8 kg × 12 次</text>
        </view>
      </view>

      <view class="choices">
        <button v-for="theme in themes" :key="theme.id"
          class="choice" :class="{ selected: preview.id === theme.id }"
          :aria-label="theme.name + (preview.id === theme.id ? '，已选' : '')" @click="preview = theme">
          <image :src="'/static/themes/' + theme.id + '.jpg'" mode="aspectFill" />
          <text>{{ theme.name }}</text>
          <text v-if="theme.id === preview.id" class="check">✓</text>
        </button>
      </view>
      <button class="primary" :disabled="preview.id === activeTheme.id" @click="save">
        {{ preview.id === activeTheme.id ? '当前主题' : '应用主题' }}
      </button>
      <view class="caption muted">仅保存在当前设备</view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { activeTheme, applyTheme, themes } from '../../themes'
import { navigationStyle } from '../../navigation'

const bar = navigationStyle()
const preview = shallowRef(activeTheme.value)

function back() {
  if (getCurrentPages().length > 1) uni.navigateBack()
  else uni.reLaunch({ url: '/pages/index/index' })
}

function save() {
  try {
    applyTheme(preview.value)
  } catch {
    uni.showToast({ title: '主题保存失败，请重试', icon: 'none' })
    return
  }
  back()
}
</script>

<style>
.picker-page { padding: 0 36rpx calc(28rpx + env(safe-area-inset-bottom)); }
.picker-bar {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 34rpx;
  font-weight: 700;
}
.picker-bar .back {
  position: absolute;
  left: -24rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 88rpx;
  height: 88rpx;
}
.picker-bar .arrow { transform: rotate(-135deg); }
.picker-content { max-width: 560px; margin: 38rpx auto 0; }
.picker-content .title { font-size: 50rpx; font-weight: var(--weight); }
.picker-content .art { margin: 20rpx 0; }
.picker-content .sample { display: flex; align-items: center; gap: 24rpx; padding: 0 24rpx 0 0; overflow: hidden; }
.lift { width: 162rpx; height: 162rpx; }
.choices { display: flex; gap: 18rpx; margin: 44rpx 0 36rpx; }
.choices .choice {
  flex: 1;
  border: 4rpx solid var(--line);
  border-radius: 24rpx;
  overflow: hidden;
  padding: 7rpx 7rpx 14rpx;
  font-size: 27rpx;
  font-weight: 650;
}
.choices .choice.selected { background: var(--soft); border-color: var(--green); }
.choice image { display: block; width: 100%; height: 130rpx; border-radius: 15rpx; margin-bottom: 12rpx; }
.choice .check {
  position: absolute;
  top: 12rpx;
  right: 12rpx;
  width: 36rpx;
  height: 36rpx;
  line-height: 36rpx;
  border-radius: 50%;
  background: #095e47;
  color: white;
}
.picker-content .primary[disabled] { color: var(--green); background: var(--soft); box-shadow: none; }
.caption { text-align: center; margin-top: 20rpx; }
@media (max-height: 650px) {
  .picker-content { margin-top: 14rpx; }
  .choices { margin: 24rpx 0; }
}
</style>
