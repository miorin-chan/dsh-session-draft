import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { createDrafts } from '../src/client/drafts.ts'

let registration
const browser = new EventTarget()
Object.assign(browser, { __ModuleLoader__: { load(entry) { registration = entry } } })
globalThis.window = browser
await import('../client.js')
const require = createRequire(import.meta.url)
const plugin = registration.factory(require)

function withStorage(records) {
  const entries = Object.entries(records)
  return Object.assign(new EventTarget(), {
    localStorage: {
      length: entries.length,
      key: index => entries[index]?.[0] ?? null,
      getItem: key => records[key] ?? null,
    },
  })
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

test('observes composer text and attachments separately', () => {
  const effects = []
  const observer = registration.factory(name => name === 'react'
    ? { ...require('react'), useEffect: run => { effects.push(run) } }
    : require(name))
  const services = new Map()
  let observe
  observer.apply({
    effect(setup) { setup() },
    provide(key, value) { services.set(key, value); return () => {} },
    locale: { register: () => () => {} },
    slots: {
      inject: (_name, setup) => setup(),
      register(options, component) {
        if (options.name === 'conversation.input.overlay') observe = component
        return () => {}
      },
    },
  })
  const render = input => {
    observe({ sessionId: 'session', useInput: select => select(input) })
    for (const run of effects.splice(0)) run()
    return services.get('sessionDraftIndicators').getSnapshot().has('session')
  }
  assert.equal(render({ draft: ' \n', attachmentIds: [] }), false)
  assert.equal(render({ draft: '', attachmentIds: ['image'] }), true)
  assert.equal(render({ draft: 'text', attachmentIds: [] }), true)
  assert.equal(render({ draft: '', attachmentIds: [] }), false)
})

test('registers the native slots and withdraws its optional service on unload', () => {
  const cleanups = []
  const slots = new Map()
  const services = new Map()
  const ctx = {
    effect(setup) { cleanups.push(setup()) },
    provide(key, value) {
      services.set(key, value)
      return () => services.delete(key)
    },
    locale: {
      register(namespace, labels) {
        assert.equal(namespace, 'dsh-session-draft')
        assert.equal(Object.keys(labels).length, 8)
        return () => {}
      },
    },
    slots: {
      inject(name, setup) { return setup() },
      register(options, component) {
        assert.equal(typeof component, 'function')
        slots.set(options.name, options)
        return () => slots.delete(options.name)
      },
    },
  }

  assert.equal(registration.id, '@miorin/dsh-session-draft')
  assert.deepEqual(plugin.inject, ['slots', 'locale'])
  plugin.apply(ctx)
  assert.deepEqual([...slots.keys()], ['conversation.input.overlay', 'sidebar.session.row.leading'])
  assert.deepEqual([...services.get('sessionDraftIndicators').getSnapshot()], [])
  for (const cleanup of cleanups.reverse()) cleanup()
  assert.equal(slots.size, 0)
  assert.equal(services.size, 0)
})
