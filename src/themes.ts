import { shallowRef } from 'vue'

export const themes = [
  { id: 'minimal', name: '奶牛猫', style: '极简线稿' },
  { id: 'watercolor', name: '奶油橘猫', style: '水彩绘本' },
  { id: 'comic', name: '热血狸花', style: '复古漫画' },
] as const

export type Theme = typeof themes[number]
const storageKey = 'stronger.theme'

function restoreTheme(): Theme {
  try {
    const id: unknown = uni.getStorageSync(storageKey)
    return themes.find(theme => theme.id === id) ?? themes[0]
  } catch {
    return themes[0]
  }
}

export const activeTheme = shallowRef<Theme>(restoreTheme())

export function applyTheme(theme: Theme) {
  // 写入成功后再通知已打开的页面，避免保存失败时显示错误的当前主题。
  uni.setStorageSync(storageKey, theme.id)
  activeTheme.value = theme
}
