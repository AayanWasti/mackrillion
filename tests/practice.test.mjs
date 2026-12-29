import { test } from 'node:test'
import assert from 'node:assert/strict'
import { practice } from '../src/practice.ts'

test('four full guest dives draw 28 different prompts and avoid immediate repeats', () => {
  const prompts = []
  for (let round = 0; round < 5; round++) {
    const game = practice()
    const day = game.start(0)
    assert.equal(day.questions.length, 7)
    assert.equal(new Set(day.questions.map(q => q.category)).size, 7)
    for (const [i,q] of day.questions.entries()) {
      const opened = game.start(i)
      assert.equal(opened.questions[i].status, 'open')
      const wrong = game.answer(i, 'this is not an answer')
      assert.equal(wrong.questions[i].ends_at, opened.questions[i].ends_at)
      assert.equal(wrong.total_depth, 0)
      prompts.push(q.prompt)
    }
  }
  assert.equal(new Set(prompts.slice(0,28)).size,28)
  assert.equal(new Set(prompts.slice(-14)).size,14)
})

test('leaving early does not bring the same first question back',()=>{
  const first = practice().start(0).questions[0].prompt
  assert.ok(practice().start(0).questions.every(q=>q.prompt!==first))
})
