import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

const read = file => readFileSync(new URL('../src/pages/workout/' + file, import.meta.url), 'utf8')
const presets = JSON.parse(read('presets.json'))
const { outputText } = ts.transpileModule(read('catalog.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
})

function setup(detail, uni) {
  const api = { getExercise: async () => detail }
  const catalog = {}
  vm.runInNewContext(outputText, { exports: catalog, uni, require: path => path === '../../api' ? api : { default: presets } })
  return catalog
}

test('组合按配置顺序匹配本库 ID，不展示缺少动作的组合', () => {
  const { availablePresets } = setup()
  const codes = new Set(presets.flatMap(p => p.items.map(i => i.code)))
  const items = [...codes].reverse().map(code => ({ id: 'id-' + code, code }))
  assert.equal(availablePresets([]).length, 0)
  const all = availablePresets(items)
  assert.equal(all.length, 3)
  assert.deepEqual(all.map(p => p.items.reduce((n, i) => n + i.count, 0)), [5, 10, 5])
  assert.equal(all[1].ids[4], 'id-forearm_plank')
  assert.equal(all[1].items[4].target, 30)
  const partial = availablePresets(items.filter(i => i.code !== 'bodyweight_squat'))
  assert.deepEqual(partial.map(p => p.name), ['弹力带入门'])
})

test('详情按主练、辅助、稳定排序并隐藏空角色', async () => {
  let content
  const catalog = setup({
    name_zh: '示例', muscles: [{ role: 3, name_zh: '竖脊肌' }, { role: 1, name_zh: '臀大肌' }],
    steps: ['起身'], key_cues: [], common_mistakes: ['后仰'],
  }, { showModal: options => { content = options.content } })
  await catalog.showDetail('test')
  assert.equal(content, '主练 · 臀大肌\n稳定 · 竖脊肌\n起身\n常见错误 · 后仰')
})
