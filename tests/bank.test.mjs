import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bank, checkAnswer, getChallenge, normalize } from '../src/game.ts'
import { practice } from '../src/practice.ts'

test('practice and mock resolve each spelling to the same six depth tiers', () => {
  const tiers = {
    Common: 100,
    Uncommon: 250,
    Rare: 450,
    'Very Rare': 650,
    'Deep Cut': 850,
    'One in a MacKrillion': 1000,
  }
  for (const item of bank.flat()) {
    assert.ok(item.answers.length >= 20, item.prompt)
    assert.deepEqual(
      new Set(item.answers.map((a) => a.tier)),
      new Set(Object.keys(tiers)),
    )
    assert.equal(checkAnswer(item.id, '!!!'), null)
    for (const { answer, aliases, tier } of item.answers) {
      for (const alias of aliases)
        assert.deepEqual(checkAnswer(item.id, alias), {
          answer,
          tier,
          depth: tiers[tier],
        })
      assert.equal(
        checkAnswer(item.id, answer.toUpperCase() + '!').answer,
        answer,
      )
    }
  }
  assert.equal(normalize(' The CAFÉ & Tea '), 'cafeandtea')
})
test('mock rotates without exposing answer keys in the challenge', () => {
  const days = ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']
  const all = days.flatMap((d) => getChallenge(d).questions)
  assert.equal(new Set(all.map((q) => q.prompt)).size, 28)
  assert.ok(all.every((q) => !('answers' in q)))
})
test('a guest can finish all seven rounds, including the highest tier', () => {
  const game = practice()
  for (let i = 0; i < 7; i++) {
    const q = game.start(i).questions[i]
    const item = bank.flat().find((t) => t.prompt === q.prompt)
    assert.equal(game.answer(i, '???').questions[i].ends_at, q.ends_at)
    const day = game.answer(i, item.answers.at(-1).answer)
    assert.equal(day.total_depth, 1000 * (i + 1))
    assert.equal(day.completed, i === 6)
    assert.equal(game.answer(i, 'again').total_depth, day.total_depth)
  }
})
