import { click, completeSession, composerElement as composer, moveAway, newSession, q as query, sessionRow, typeMessage, type Pilot } from '@miorin/dsh-plugin-shots'

const message = '还要确认暗色主题下的截图说明。'
const row = sessionRow()
const marker = `[data-dsh-session-draft][aria-label="有未发送的草稿"]`
const finder = query('[data-sidebar-list-area] [role="tree"]')

export default {
  scenes: [{
    id: 'main',
    async capture(page) {
      await completeSession(page)
      await page.waitFor(`Boolean(${row}) && !(${row}).querySelector(${JSON.stringify(marker)})`)
      await typeMessage(page, message)
      await page.waitFor(`(${row})?.querySelector(${JSON.stringify(marker)})?.getClientRects().length`)
      await click(page, newSession)
      const witness = await page.waitFor(`(() => {
        const row = ${row}
        const mark = row?.querySelector(${JSON.stringify(marker)})
        if (!row || row.getAttribute('aria-selected') === 'true' || !mark?.getClientRects().length) return false
        if ((${composer})?.textContent.trim() || !(${sessionRow('新会话')})) return false
        return { title: row.children[1].textContent, marker: mark.getAttribute('aria-label'), current: (${sessionRow('新会话')}).innerText.trim() }
      })()`)
      await click(page, row)
      const restoredDraft = await page.waitFor(`(${composer})?.textContent === ${JSON.stringify(message)} && (${composer}).textContent`)
      await click(page, newSession)
      await page.waitFor(`(${row})?.getAttribute('aria-selected') !== 'true' && (${row})?.querySelector(${JSON.stringify(marker)})?.getClientRects().length`)
      await moveAway(page)
      return { finder, padding: 6, witness: { background: witness, restoredDraft } }
    },
  }],
} satisfies Pilot
