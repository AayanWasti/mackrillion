import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ascentDuration,
  flightRank,
  ground,
  hop,
  perches,
  perchFor,
  roof,
  sceneHeight,
  summit,
  wingPose,
  wingRate,
} from '../src/flightMath.ts'
test('takeoff, climb and landing fit inside the server gap', () => {
  for (const award of [0, 100, 250, 450, 650, 850, 1000])
    assert.ok(520 + ascentDuration(award) + 480 < 3500)
})
test('every award reaches a higher perch, in proportion to the score', () => {
  assert.equal(perches[perchFor(0)], ground)
  for (let i = 1; i < perches.length; i++)
    assert.ok(perches[i] > perches[i - 1])
  for (let total = 0; total < roof; total += 50) {
    for (const award of [100, 250, 450, 650, 850, 1000])
      assert.ok(perchFor(total + award) > perchFor(total), total + '+' + award)
    assert.ok(Math.abs(perches[perchFor(total)] - (total / roof) * summit) < 90)
  }
})
test('a hop leaves one perch, never dips under it and ends on the next', () => {
  for (const [a, b] of [
    [0, 1],
    [3, 9],
    [20, 31],
    [46, perches.length - 1],
  ]) {
    const [from, to] = [perches[a], perches[b]]
    assert.ok(Math.abs(hop(from, to, 1, 0).y - from) < 1e-6)
    assert.ok(Math.abs(hop(from, to, 1, 1).y - to) < 1e-6)
    assert.ok(Math.abs(hop(from, to, 1, 1).x) < 1e-6)
    let last = from
    for (let i = 0; i <= 86; i++) {
      const { y } = hop(from, to, 1, i / 100)
      assert.ok(y >= last - 1e-6)
      last = y
    }
  }
})
test('service labels and machine keys select the same flight effects', () => {
  const names = [
    'Common',
    'Uncommon',
    'Rare',
    'Very Rare',
    'Deep Cut',
    'One in a MacKrillion',
  ]
  names.forEach((name, i) => {
    assert.equal(flightRank(name), i)
    assert.equal(flightRank(name.toLowerCase().replaceAll(' ', '_')), i)
  })
  assert.equal(flightRank(), 0)
})
test('the wing stroke loops without a jump and folds only on the way up', () => {
  for (let i = 0; i < 200; i++) {
    const a = wingPose(i / 200),
      b = wingPose((i + 1) / 200)
    assert.ok(Math.abs(a.arm - b.arm) < 0.05)
    assert.ok(Math.abs(a.hand - b.hand) < 0.1)
  }
  assert.ok(wingPose(0.21).hand > wingPose(0.21).arm)
  assert.ok(wingPose(0.7).hand < wingPose(0.7).arm)
  assert.ok(wingRate(1, 5) > wingRate(1, 0))
  assert.ok(wingRate(1, 0) > wingRate(0, 0))
})
test('a score of 5000 reaches the roof and higher scores stay there', () => {
  assert.equal(sceneHeight(0), 0)
  assert.ok(perches[perchFor(4950)] < summit)
  for (const total of [5000, 5400, 7000]) {
    assert.equal(sceneHeight(total), 7000)
    assert.equal(perches[perchFor(total)], summit)
  }
})
