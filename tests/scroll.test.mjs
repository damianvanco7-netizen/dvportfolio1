import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

// Load the same classic script used by the static gallery.
const script = readFileSync(new URL('../public/gallery-state.js', import.meta.url), 'utf8')
const gallery = runInNewContext(script + '\ngalleryState')

function steps(events) {
  const wheel = gallery.createWheelGesture()
  const result = []
  for (const [time, dx, dy, discrete] of events) {
    const gesture = wheel.push(dx, dy, time, discrete)
    if (gesture?.step) result.push(gesture.axis + (gesture.delta > 0 ? '+' : '-'))
  }
  return result
}

test('individual wheel ticks remain responsive even during a project transition', () => {
  const ticks = Array.from({ length: 5 }, (_, i) => [85 * i, 0, 100])
  assert.deepEqual(steps(ticks), Array(5).fill('y+'))
  assert.deepEqual(steps([[0, 0, -16, true], [20, 0, -16, true]]), ['y-', 'y-'])
})

test('small initial drift and a delayed horizontal packet cause just one turn', () => {
  assert.deepEqual(steps([[0, 0, 1], [10, -15, 0], [175, -50, 0]]), ['x-'])
  assert.deepEqual(steps([[0, -2, 0], [8, 0, 5], [16, 0, 7]]), ['y+'])
})

test('a change of axis or direction does not require waiting for a timeout', () => {
  assert.deepEqual(steps([[0, 0, 60], [42, 0, -50], [90, 45, 0], [120, -50, 0], [155, 1, 50]]),
    ['y+', 'y-', 'x+', 'x-', 'y+'])
})

test('trackpad momentum does not repeat a turn, but a new push advances again', () => {
  const speeds = [2, 10, 28, 54, 35, 18, 12, 8, 4, 3, 2, 1]
  assert.deepEqual(steps(speeds.map((n, i) => [16 * i, n, 0])), ['x+'])
  const vertical = speeds.map((n, i) => [16 * i, 0, n])
  assert.deepEqual(steps(vertical), ['y+'])
  assert.deepEqual(steps([...vertical, [208, 0, 18]]), ['y+', 'y+'])
})

test('touch movement waits for a clear direction and ignores tap jitter', () => {
  assert.equal(gallery.gestureAxis(2, 7, 10), null)
  assert.equal(gallery.gestureAxis(17, 18, 16), null)
  assert.equal(gallery.gestureAxis(-24, 10, 16), 'x')
  assert.equal(gallery.gestureAxis(4, -13, 10), 'y')
})
