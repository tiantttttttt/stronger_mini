import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'
import * as vue from 'vue'

const source = readFileSync(new URL('../src/themes.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
})

function load(uni) {
  const exports = {}
  vm.runInNewContext(outputText, { exports, uni, require: name => {
    assert.equal(name, 'vue')
    return vue
  } })
  return exports
}

test('首次使用、未知偏好及读取失败时默认使用奶牛猫', () => {
  for (const value of [undefined, '', 'unknown', { id: 'comic' }]) {
    assert.equal(load({ getStorageSync: () => value }).activeTheme.value.id, 'minimal')
  }
  assert.equal(load({ getStorageSync() { throw new Error() } }).activeTheme.value.id, 'minimal')
})

test('三套主题的插画可用，切换即时生效，重启仅从本地恢复主题', () => {
  const storage = new Map()
  const uni = {
    getStorageSync: key => storage.get(key),
    setStorageSync: (key, value) => storage.set(key, value),
  }
  const { themes, activeTheme, applyTheme } = load(uni)
  assert.deepEqual(Array.from(themes, theme => theme.id), ['minimal', 'watercolor', 'comic'])
  for (const theme of [themes[1], themes[2], themes[0]]) {
    for (const suffix of ['', '-lift']) {
      const file = new URL('../src/static/themes/' + theme.id + suffix + '.jpg', import.meta.url)
      assert.ok(statSync(file).size > 0)
    }
    applyTheme(theme)
    assert.equal(activeTheme.value.id, theme.id)
    assert.deepEqual([...storage], [['stronger.theme', theme.id]])
    assert.equal(load(uni).activeTheme.value.id, theme.id)
  }
})

test('写入失败保留之前的主题', () => {
  const { themes, activeTheme, applyTheme } = load({
    getStorageSync: () => 'watercolor',
    setStorageSync() { throw new Error('full') },
  })
  assert.throws(() => applyTheme(themes[2]), /full/)
  assert.equal(activeTheme.value.id, 'watercolor')
})
