// Run with node --experimental-strip-types --test tests/weather.test.mjs (Node 22.6+).
import test from 'node:test'
import assert from 'node:assert/strict'
import { conditions, sceneAt } from '../src/weather.ts'

test('WMO conditions map to surface effects', () => {
  assert.deepEqual(
    [0, 2, 3, 45, 48, 51, 65, 71, 77, 82, 86, 95, 99].map(conditions),
    [
      'clear',
      'clouds',
      'overcast',
      'fog',
      'fog',
      'rain',
      'rain',
      'snow',
      'snow',
      'rain',
      'snow',
      'storm',
      'storm',
    ],
  )
})

test('Toronto date drives seasonal art across UTC midnight', () => {
  assert.equal(sceneAt(Date.parse('2026-12-01T04:59Z')).season, 3)
  assert.equal(sceneAt(Date.parse('2026-12-01T05:00Z')).season, 0)
  assert.equal(sceneAt(Date.parse('2026-06-01T04:00Z')).season, 2)
})

test('local solar events, stale conditions and offline fallback', () => {
  const day = Date.parse('2026-06-10T00:00Z') / 1000
  const report = {
    daily: {
      sunrise: [day + 36000, day + 122400],
      sunset: [day + 90000, day + 176400],
    },
    current: { time: day + 36000, weather_code: 61 },
  }
  const at = (h) => sceneAt((day + h * 3600) * 1000, report)
  assert.deepEqual(
    [8, 10, 15, 25, 27, 34].map((h) => at(h).phase),
    ['night', 'dawn', 'day', 'dusk', 'night', 'dawn'],
  )
  assert.equal(at(10).weather, 'rain')
  assert.equal(at(15).weather, 'clear')
  assert.equal(sceneAt(day * 1000).weather, 'clear')
})
