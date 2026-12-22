import { click, completeSession, composerElement as composer, fixtureText, moveAway, newSessionButton, q as query, sessionRow, typeMessage, type Pilot } from '@miorin/dsh-plugin-shots'

const finder = query('[data-sidebar-list-area] [role="tree"]')

export default {
  locales: ['zh', 'en'],
  scenes: [{
    id: 'main',
    async capture(page, { locale, pick }) {
      const message = pick('还要确认暗色主题下的截图说明。', 'Check the captions for the dark theme too.')
      const text = fixtureText(locale)
      const row = sessionRow(text.title)
      const blank = sessionRow(text.newSession)
      const newSession = newSessionButton(locale)
      const marker = `[data-dsh-session-draft][aria-label=${JSON.stringify(pick('有未发送的草稿', 'Unsent draft'))}]`
      await completeSession(page, undefined, locale)
      await page.waitFor(`Boolean(${row}) && !(${row}).querySelector(${JSON.stringify(marker)})`)
      await typeMessage(page, message)
      await page.waitFor(`(${row})?.querySelector(${JSON.stringify(marker)})?.getClientRects().length`)
      await click(page, newSession)
      const witness = await page.waitFor(`(() => {
        const row = ${row}
        const mark = row?.querySelector(${JSON.stringify(marker)})
        if (!row || row.getAttribute('aria-selected') === 'true' || !mark?.getClientRects().length) return false
        if ((${composer})?.textContent.trim() || !(${blank})) return false
        return { title: row.children[1].textContent, marker: mark.getAttribute('aria-label'), current: (${blank}).innerText.trim() }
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
