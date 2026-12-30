import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

const source = readFileSync(new URL('../src/workoutDate.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
})
const calendar = {}
vm.runInNewContext(outputText, { exports: calendar })

test('同一时刻在上海已是下周一，在洛杉矶仍是周日', () => {
  const time = new Date('2026-12-27T16:10:00Z')
  const shanghai = calendar.workoutCalendar('Asia/Shanghai')(time)
  const la = calendar.workoutCalendar('America/Los_Angeles')(time)
  assert.equal(shanghai, '2026-12-28')
  assert.equal(la, '2026-12-27')
  const week = calendar.weekDates(shanghai)
  assert.equal(week[0].today, true)
  assert.equal(week[6].date, '2027-01-03')
  assert.equal(calendar.weekDates(la)[6].today, true)
})

test('夏令时切换前后使用当日的时区偏移', () => {
  const date = calendar.workoutCalendar('America/New_York')
  assert.equal(date(new Date('2026-03-08T04:30:00Z')), '2026-03-07')
  assert.equal(date(new Date('2026-03-09T04:30:00Z')), '2026-03-09')
})

test('缺少 Intl 的运行环境仍可显示北京时间和 UTC', () => {
  const fallback = {}
  vm.runInNewContext(outputText, { exports: fallback, Intl: undefined })
  const time = new Date('2026-12-27T16:10:00Z')
  assert.equal(fallback.workoutCalendar('Asia/Shanghai')(time), '2026-12-28')
  assert.equal(fallback.workoutCalendar('UTC')(time), '2026-12-27')
})

test('月历按周一对齐，保留闰日和第六行', () => {
  const leap = calendar.monthDates('2024-02-05')
  assert.equal(leap.offset, 3)
  assert.equal(leap.days.at(-1), '2024-02-29')
  const august = calendar.monthDates('2026-08-31')
  assert.equal(august.offset, 5)
  assert.equal(august.days[30], '2026-08-31')
  assert.equal(calendar.monthDates('2027-02-11').offset, 0)
  assert.equal(calendar.monthDates('2027-02-11').days.length, 28)
  assert.equal(calendar.monthDates('2026-12-30').days.length, 31)
})

test('趋势包括当天，跨年按日连续排列', () => {
  const week = calendar.trendDates('2027-01-02', 7)
  assert.equal(week[0], '2026-12-27')
  assert.equal(week[6], '2027-01-02')
  assert.equal(calendar.trendDates('2024-03-29', 30)[0], '2024-02-29')
})
