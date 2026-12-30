import { getExercise, type Exercise } from '../../api'
import presets from './presets.json'

export type Preset = typeof presets[number]

export function availablePresets(items: Exercise[]) {
  const ids = new Map(items.map(item => [item.code, item.id]))
  return presets.filter(p => p.items.every(item => ids.has(item.code)))
    .map(p => ({ ...p, ids: p.items.map(item => ids.get(item.code)!) }))
}

export async function showDetail(id: string) {
  try {
    const item = await getExercise(id)
    const muscles = ['主练', '辅助', '稳定'].map((label, index) => {
      const names = item.muscles.filter(m => m.role === index + 1).map(m => m.name_zh)
      return names.length ? label + ' · ' + names.join('、') : ''
    })
    const content = [...muscles, item.start_position, ...item.steps, item.breathing_cue,
      ...item.key_cues, ...item.common_mistakes.map(m => '常见错误 · ' + m), item.contraindication_note]
    uni.showModal({ title: item.name_zh, content: content.filter(Boolean).join('\n'), showCancel: false })
  } catch {
    uni.showToast({ title: '动作详情读取失败', icon: 'none' })
  }
}
