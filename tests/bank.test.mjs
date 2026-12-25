import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  bank,
  checkAnswer,
  getChallenge,
  normalize,
  otherForms,
  suggestAnswer,
} from '../src/game.ts'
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
    assert.ok(item.answers.length >= 50, item.prompt)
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
test('each spelling belongs to one answer, so no guess is ambiguous', () => {
  for (const item of bank.flat()) {
    const all = item.answers.flatMap((a) => a.aliases)
    assert.ok(!all.includes(''), item.prompt)
    assert.equal(new Set(all).size, all.length, item.prompt)
  }
})
test('campus places work by name, short form and nickname', () => {
  const { id } = bank.flat().find((q) => q.prompt.includes('Meet me on campus'))
  for (const [guess, answer] of [
    ['University Hall', 'University Hall'],
    ['UH', 'University Hall'],
    ['uni hall', 'University Hall'],
    ['BSB', 'Burke Science Building'],
    ['Burke Science', 'Burke Science Building'],
    ['musc', 'McMaster University Student Centre'],
    ['student center', 'McMaster University Student Centre'],
    ['Mills', 'Mills Library'],
    ['JHE', 'John Hodgins Engineering Building'],
    ['timmies', 'Tim Hortons'],
    ['1280', 'TwelvEighty'],
  ])
    assert.equal(checkAnswer(id, guess)?.answer, answer, guess)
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
test('singular and plural both count, without mixing up two answers', () => {
  const answer = (prompt, guess) =>
    checkAnswer(
      bank.flat().find((q) => q.prompt.includes(prompt)).id,
      guess,
    )?.answer
  assert.equal(answer('Laundry day', 'shirts'), 'Shirt')
  assert.equal(answer('vitamins', 'strawberries'), 'Strawberry')
  assert.equal(answer('vitamins', 'Raspberries'), 'Raspberry')
  assert.equal(answer('Therapy dogs', 'huskies'), 'Husky')
  assert.equal(answer('hand tool', 'knives'), undefined)
  assert.equal(answer('Laundry day', 'sokz'), undefined)
  for (const item of bank.flat()) {
    const listed = new Map()
    const owners = new Map()
    for (const { answer, aliases } of item.answers)
      for (const alias of aliases) {
        listed.set(alias, answer)
        for (const form of otherForms(alias))
          owners.set(form, [...(owners.get(form) ?? []), answer])
      }
    for (const [form, names] of owners) {
      const hit = checkAnswer(item.id, form)
      if (!hit) continue
      if (listed.has(form)) assert.equal(hit.answer, listed.get(form), form)
      else assert.ok(names.includes(hit.answer), form)
    }
  }
})
test('a likely typo offers one answer, and never a course code or short word', () => {
  const offer = (prompt, guess) =>
    suggestAnswer(
      bank.flat().find((q) => q.prompt.includes(prompt)).id,
      guess,
    )
  assert.equal(offer('kind of cheese', 'mozarella'), 'Mozzarella')
  assert.equal(offer('kind of cheese', 'Parmesna!'), 'Parmesan')
  assert.equal(offer('Therapy dogs', 'golden retreiver'), 'Golden retriever')
  assert.equal(offer('vitamins', 'rasberry'), 'Raspberry')
  assert.equal(offer('kind of cheese', 'mzarela stick'), null)
  assert.equal(offer('kind of cheese', 'brei'), null)
  assert.equal(offer('kind of cheese', 'mozarella 1'), null)
  assert.equal(offer('kind of cheese', ''), null)
  for (const item of bank.flat())
    for (const { answer } of item.answers)
      assert.equal(checkAnswer(item.id, answer)?.answer, answer)
})
test('a typo scores nothing until the player says yes', () => {
  const game = practice()
  const item = bank
    .flat()
    .find((t) => t.prompt === game.start(0).questions[0].prompt)
  const { answer } = item.answers.find(
    (a) =>
      /^[a-z]{7,}$/i.test(a.answer) &&
      suggestAnswer(item.id, a.answer + 'q') === a.answer,
  )
  const typo = game.answer(0, answer + 'q')
  assert.equal(typo.suggestion, answer)
  assert.equal(typo.questions[0].status, 'open')
  assert.equal(typo.total_depth, 0)
  const yes = game.answer(0, typo.suggestion)
  assert.equal(yes.suggestion, null)
  assert.equal(yes.questions[0].result.answer, answer)
})
