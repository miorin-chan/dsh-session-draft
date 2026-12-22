// DSH 0.2.2-rc.5, dsh-client-ui-conversation/src/client/stores.ts (readConversationDraft).
// Browser-local, read-only fallback for sessions whose composer has not mounted yet.
const conversationKey = 'dsh.conversation.'

/** What one mounted composer currently holds. */
export interface LiveDraft {
  readonly text: boolean
  readonly attachments: boolean
}

export function hasDraftText(text: string): boolean {
  return text.trim() !== ''
}

function savedDraftPresent(raw: string | null): boolean {
  if (raw === null) return false
  try {
    const saved: unknown = JSON.parse(raw)
    if (typeof saved !== 'object' || saved === null || !('draft' in saved)) return false
    const { draft } = saved
    if (typeof draft === 'string') return hasDraftText(draft)
    return typeof draft === 'object' && draft !== null && 'text' in draft
      && typeof draft.text === 'string' && hasDraftText(draft.text)
  } catch {
    return false
  }
}

function withMember(ids: ReadonlySet<string>, id: string, present: boolean): ReadonlySet<string> {
  if (present === ids.has(id)) return ids
  return new Set(present ? [...ids, id] : [...ids].filter(other => other !== id))
}

export function createDrafts(browser: Window) {
  const listeners = new Set<() => void>()
  let storage: Storage | undefined
  // DSH saves draft text in localStorage but keeps attachments only in the page that added them,
  // so a storage event says nothing about this page's attachments.
  let written: ReadonlySet<string> = new Set()
  let attached: ReadonlySet<string> = new Set()

  try {
    storage = browser.localStorage
    const saved = new Set<string>()
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index)
      if (key?.startsWith(conversationKey) && savedDraftPresent(storage.getItem(key))) {
        saved.add(key.slice(conversationKey.length))
      }
    }
    written = saved
  } catch {
    // Live composer state is still available if storage is blocked.
  }
  let ids = written

  function publish(nextWritten: ReadonlySet<string>, nextAttached: ReadonlySet<string>): void {
    written = nextWritten
    attached = nextAttached
    const next = new Set([...written, ...attached])
    if (next.size === ids.size && [...next].every(id => ids.has(id))) return
    ids = next
    for (const listener of listeners) listener()
  }

  function update(sessionId: string, live: LiveDraft): void {
    publish(withMember(written, sessionId, live.text), withMember(attached, sessionId, live.attachments))
  }

  function onStorage(event: StorageEvent): void {
    if (storage === undefined || event.storageArea !== storage) return
    if (event.key === null) {
      publish(new Set(), attached)
    } else if (event.key.startsWith(conversationKey)) {
      const sessionId = event.key.slice(conversationKey.length)
      publish(withMember(written, sessionId, savedDraftPresent(event.newValue)), attached)
    }
  }

  browser.addEventListener('storage', onStorage)
  return {
    source: {
      getSnapshot: () => ids,
      subscribe(listener: () => void) {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      },
    },
    update,
    dispose() {
      browser.removeEventListener('storage', onStorage)
      listeners.clear()
    },
  }
}
