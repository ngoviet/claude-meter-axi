// Hook StatusLine trên engine thử: dòng dài tới engine thành nhiều dòng, dòng vừa giữ nguyên.
import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

const LINE = 'claude-opus-5-5 effort medium | D:/code/claude-meter-axi | cache 96%'

/** Text mà engine nhận từ hook của mod, ở terminal rộng columns cột. */
async function handed($: Engine, on: On, columns: number, maxRows = 5): Promise<string | null | undefined> {
  let seen: string | null | undefined
  on('ui.render', { component: 'StatusLine' }, (_, e) => {
    seen = e.props.text
    return { type: 'engine', ref: 0 } as never
  })
  const props = { isManaged: false, isWorking: false, maxRows, columns, text: LINE }
  const ui = await $.ui.mount({ plugin: 'session-meter', surface: 'terminal', component: 'StatusLine', props })
  await ui.drawn()
  await ui.unmount()
  return seen
}

test('a narrow terminal hands the engine the line in rows', async ($, on) => {
  expect(await handed($, on, 40)).toBe('claude-opus-5-5 effort medium' + String.fromCharCode(27) + '[0m\nD:/code/claude-meter-axi | cache 96%')
})

test('a wide terminal hands it on unchanged', async ($, on) => {
  expect(await handed($, on, 200)).toBe(LINE)
})

test('a one-row footer hands it on unchanged', async ($, on) => {
  expect(await handed($, on, 40, 1)).toBe(LINE)
})
