import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import {
  assertEightLocaleParity,
  createMemoryStorage,
  createTestContext,
  installDomEnvironment,
  loadClientBundle,
} from '@miorin/dsh-plugin-test-kit'
import { createDrafts } from '../src/client/drafts.ts'

const dom = installDomEnvironment({ fromUrl: import.meta.url })
after(() => { dom.restore() })

const bundle = loadClientBundle(new URL('../client.js', import.meta.url), {
  expectedId: '@miorin/dsh-session-draft',
})
const plugin = bundle.plugin

function withStorage(records: Record<string, string> = {}) {
  return Object.assign(new dom.window.EventTarget(), {
    localStorage: createMemoryStorage(records),
  })
}

function installWindow(browser: EventTarget & { localStorage: Storage }) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', { value: browser, configurable: true, writable: true })
  return () => {
    if (previous !== undefined) Object.defineProperty(globalThis, 'window', previous)
    else Reflect.deleteProperty(globalThis, 'window')
  }
}

function createDraftTestContext() {
  const ctx = createTestContext()
  const provide = ctx.provide
  // @deepseek-ai/cordis provide() returns a disposer; test-kit 0.1.1 returns void.
  ctx.provide = (key: string, value?: unknown) => {
    provide(key, value)
    return () => ctx.removeService(key)
  }
  return ctx
}

function storageChange(browser, key, newValue) {
  const event = Object.assign(new Event('storage'), { key, newValue, storageArea: browser.localStorage })
  browser.dispatchEvent(event)
}

test('restores existing drafts and publishes only presence changes', () => {
  const browser = withStorage({
    'dsh.conversation.old': JSON.stringify({ draft: 'legacy draft' }),
    'dsh.conversation.rich': JSON.stringify({ draft: { text: 'rich draft', references: [] } }),
    'dsh.conversation.whitespace': JSON.stringify({ draft: '  \n' }),
    'dsh.conversation.invalid': '{',
    'other-store': JSON.stringify({ draft: 'unrelated' }),
  })
  const drafts = createDrafts(browser)
  const snapshots = []
  drafts.source.subscribe(() => snapshots.push([...drafts.source.getSnapshot()]))
  assert.deepEqual([...drafts.source.getSnapshot()], ['old', 'rich'])

  drafts.update('old', { text: true, attachments: false })
  drafts.update('live', { text: true, attachments: false })
  drafts.update('live', { text: false, attachments: false })
  storageChange(browser, 'dsh.conversation.old', null)
  assert.deepEqual(snapshots, [['old', 'rich', 'live'], ['old', 'rich'], ['rich']])

  drafts.dispose()
  storageChange(browser, 'dsh.conversation.rich', null)
  assert.deepEqual([...drafts.source.getSnapshot()], ['rich'])
})

test('marks attachment-only drafts until the page drops the attachments', () => {
  const browser = withStorage({ 'dsh.conversation.mixed': JSON.stringify({ draft: 'with a file' }) })
  const drafts = createDrafts(browser)
  const present = () => [...drafts.source.getSnapshot()]
  let updates = 0
  drafts.source.subscribe(() => { updates++ })

  drafts.update('files', { text: false, attachments: true })
  drafts.update('mixed', { text: true, attachments: true })
  assert.deepEqual(present(), ['mixed', 'files'])
  assert.equal(updates, 1)

  // Another window can save or clear text without affecting attachments held by this page.
  storageChange(browser, 'dsh.conversation.files', JSON.stringify({ draft: '', view: 'chat' }))
  storageChange(browser, 'dsh.conversation.mixed', JSON.stringify({ draft: '' }))
  storageChange(browser, null, null)
  assert.deepEqual(present().sort(), ['files', 'mixed'])
  assert.equal(updates, 1)

  drafts.update('mixed', { text: false, attachments: false })
  assert.deepEqual(present(), ['files'])
  drafts.update('files', { text: false, attachments: false })
  assert.deepEqual(present(), [])
  drafts.dispose()
})

test('observes composer text and attachments separately', async t => {
  const restoreWindow = installWindow(withStorage())
  const ctx = createDraftTestContext()
  const roots = bundle.createRootManager()
  t.after(async () => {
    await roots.unmountAllAsync()
    ctx.disposeSync()
    ctx.assertClean()
    restoreWindow()
  })
  plugin.apply(ctx)
  const entry = ctx.slots.require('conversation.input.overlay')
  const makeProps = (input: { draft: string; attachmentIds: string[] }) => ({
    sessionId: 'session',
    useInput: (select: (state: typeof input) => unknown) => select(input),
  })
  const mounted = await roots.mountSlotAsync(entry, { ownerProps: makeProps({ draft: ' \n', attachmentIds: [] }) })
  const hasDraft = () => (ctx.get('sessionDraftIndicators') as { getSnapshot(): ReadonlySet<string> }).getSnapshot().has('session')
  assert.equal(hasDraft(), false)
  await roots.act(async () => { mounted.root.render(bundle.createSlotElement(entry, { ownerProps: makeProps({ draft: '', attachmentIds: ['image'] }) })) })
  assert.equal(hasDraft(), true)
  await roots.act(async () => { mounted.root.render(bundle.createSlotElement(entry, { ownerProps: makeProps({ draft: 'text', attachmentIds: [] }) })) })
  assert.equal(hasDraft(), true)
  await roots.act(async () => { mounted.root.render(bundle.createSlotElement(entry, { ownerProps: makeProps({ draft: '', attachmentIds: [] }) })) })
  assert.equal(hasDraft(), false)
})

test('registers the native slots and withdraws its optional service on unload', (t) => {
  const restoreWindow = installWindow(withStorage())
  const ctx = createDraftTestContext()
  t.after(restoreWindow)

  assert.equal(bundle.id, '@miorin/dsh-session-draft')
  assert.deepEqual(plugin.inject, ['slots', 'locale'])
  plugin.apply(ctx)
  assert.ok(ctx.locale.hasNamespace('dsh-session-draft'))
  assertEightLocaleParity(ctx.locale.getNamespace('dsh-session-draft'))
  assert.deepEqual(
    ['conversation.input.overlay', 'sidebar.session.row.leading'].filter(name => ctx.slots.has(name)),
    ['conversation.input.overlay', 'sidebar.session.row.leading'],
  )
  assert.equal(ctx.slots.size, 2)
  assert.deepEqual([...(ctx.get('sessionDraftIndicators') as { getSnapshot(): ReadonlySet<string> }).getSnapshot()], [])
  ctx.disposeSync()
  assert.equal(ctx.slots.size, 0)
  assert.equal(ctx.get('sessionDraftIndicators'), undefined)
  ctx.assertClean()
})
