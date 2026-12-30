import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Screen } from '../src/screen.ts'

function draw(chunks: Array<string>, cols = 20, rows = 5): Array<string> {
  const screen = new Screen(cols, rows)
  for (const chunk of chunks) {
    screen.write(chunk)
  }
  return screen.lines()
}

void test('clear replaces the previous frame', () => {
  assert.deepEqual(draw(['old\nold\nold', '\u001b[H\u001b[2J\u001b[3J', 'a\n b\n']), ['a', ' b'])
})

void test('an escape sequence can be split across chunks', () => {
  assert.deepEqual(draw(['abc\u001b', '[', '2Dx']), ['axc'])
})

void test('moving the cursor up redraws in place', () => {
  assert.deepEqual(draw(['a\nb\n\u001b[2A', 'c\nd\n']), ['c', 'd'])
})

void test('saving and restoring the cursor redraws in place', () => {
  assert.deepEqual(draw(['a\nb\n\u001b7', '\u001b8\u001b[2A\r\u001b[2Kc\n']), ['c', 'b'])
})

void test('absolute positioning and erasing to the end of the line', () => {
  assert.deepEqual(draw(['hello\u001b[1;3H\u001b[K\u001b[2;4Hx']), ['he', '   x'])
})

void test('styles are combined, replaced and reset', () => {
  assert.deepEqual(draw(['\u001b[1m\u001b[31ma\u001b[32mb\u001b[0mc']), [
    '\u001b[1;31ma\u001b[0m\u001b[1;32mb\u001b[0mc',
  ])
})

void test('a space with a background color is kept', () => {
  assert.deepEqual(draw(['\u001b[38;2;1;2;3;48;5;9m \u001b[m']), [
    '\u001b[38;2;1;2;3;48;5;9m \u001b[0m',
  ])
})

void test('output taller than the screen scrolls', () => {
  assert.deepEqual(draw(['1\n2\n3\n4'], 20, 3), ['2', '3', '4'])
})

void test('output wider than the screen wraps', () => {
  assert.deepEqual(draw(['abcdef'], 3), ['abc', 'def'])
})

void test('wide characters take two columns, and unsupported sequences are ignored', () => {
  assert.deepEqual(draw(['\u001b[?25l日本\u001b(B!']), ['日本!'])
})
