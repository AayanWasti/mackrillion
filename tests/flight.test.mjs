import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ascentDuration,
  displayedAltitude,
  travelDistance,
  flightRank,
  summit,
  roof,
  sceneHeight,
  wingPose,
  wingRate,
  weave,
} from '../src/flightMath.ts'
test('each travel animation fits within the server gap and ends at the returned total', () => {
  for (const award of [0, 100, 250, 450, 650, 850, 1000]) {
    assert.ok(520 + ascentDuration(award) + 480 < 4000)
    const total = 1700 + award
    assert.equal(displayedAltitude(total, award, 0), 1700)
    assert.equal(displayedAltitude(total, award, 1), total)
    let previous = 1700
    for (let n = 0; n <= 100; n++) {
      const y = displayedAltitude(total, award, n / 100)
      assert.ok(y >= previous && y <= total)
      previous = y
    }
  }
})
test('the tower is continuous from the arch to the flag', () => {
  assert.equal(travelDistance(0), 0)
  assert.equal(travelDistance(7000), summit)
  for (let i = 1; i <= 7000; i++) {
    const diff = travelDistance(i) - travelDistance(i - 1)
    assert.ok(diff > 0 && diff < 1)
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
test('Mac leaves and rejoins the middle of the tower on every climb', () => {
  assert.ok(Math.abs(weave(0)) < 1e-9)
  assert.ok(Math.abs(weave(1)) < 1e-9)
  for (let i = 0; i <= 100; i++) assert.ok(Math.abs(weave(i / 100)) <= 1)
})
test('a score of 5000 reaches the roof and higher scores stay there', () => {
  assert.equal(roof, 5000)
  assert.equal(sceneHeight(0), 0)
  assert.ok(sceneHeight(4999) < 7000)
  for (const total of [5000, 5400, 7000])
    assert.equal(travelDistance(sceneHeight(total)), summit)
})
