// 先取档案时区的年月日，再用 UTC 做日历加减，避免设备时区和夏令时影响周界。
export function workoutCalendar(timeZone: string) {
  if (typeof Intl === 'undefined' || !Intl.DateTimeFormat?.prototype.formatToParts) {
    // 部分小程序运行环境缺少 Intl，国内训练记录按北京时间显示。
    if (timeZone === 'Asia/Shanghai') return (date: Date) => new Date(date.getTime() + 8 * 3600000).toISOString().slice(0, 10)
    if (timeZone === 'UTC') return (date: Date) => date.toISOString().slice(0, 10)
    throw new Error('当前设备不支持该时区')
  }
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  })
  return (date: Date) => {
    const parts = formatter.formatToParts(date)
    return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-')
  }
}

export function weekDates(today: string) {
  const date = new Date(today + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7)
  return Array.from('一二三四五六日', label => {
    const key = date.toISOString().slice(0, 10)
    date.setUTCDate(date.getUTCDate() + 1)
    return { date: key, label, today: key === today }
  })
}

// 周一为第一列，月初的空位不显示相邻月份的日期。
export function monthDates(today: string) {
  const month = today.slice(0, 7)
  const first = new Date(month + '-01T00:00:00Z')
  const offset = (first.getUTCDay() + 6) % 7
  first.setUTCMonth(first.getUTCMonth() + 1, 0)
  const days = Array.from({ length: first.getUTCDate() }, (_, i) => month + '-' + String(i + 1).padStart(2, '0'))
  return { offset, days }
}

export function trendDates(today: string, count: number) {
  const end = Date.parse(today + 'T00:00:00Z')
  return Array.from({ length: count }, (_, i) => new Date(end - (count - 1 - i) * 86400000).toISOString().slice(0, 10))
}
