import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ascentDuration,
  displayedAltitude,
  travelDistance,
  flightRank,
  summit,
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
