import { HISTORY_LIMIT, emptyHistory, record, redo, undo } from './history'

describe('history', () => {
  it('records the present as an undo step and clears the redo stack', () => {
    expect(record({ past: [1], future: [5] }, 2)).toEqual({ past: [1, 2], future: [] })
  })

  it(`drops the oldest step beyond ${HISTORY_LIMIT}`, () => {
    let history = emptyHistory<number>()
    for (let k = 0; k < HISTORY_LIMIT + 5; k++) history = record(history, k)
    expect(history.past).toHaveLength(HISTORY_LIMIT)
    expect(history.past[0]).toBe(5)
  })

  it('undoes then redoes, moving the present between the stacks', () => {
    const undone = undo({ past: [1, 2], future: [] }, 3)
    expect(undone).toEqual({ present: 2, history: { past: [1], future: [3] } })
    expect(undone && redo(undone.history, undone.present)).toEqual({ present: 3, history: { past: [1, 2], future: [] } })
  })

  it('has nothing to undo or redo when the stacks are empty', () => {
    expect(undo(emptyHistory(), 1)).toBeUndefined()
    expect(redo(emptyHistory(), 1)).toBeUndefined()
  })
})
