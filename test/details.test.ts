import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Container, Spacer, Text } from '@earendil-works/pi-tui'
import type { Component } from '@earendil-works/pi-tui'
import { collapseDetails } from '../src/details.ts'

class ExpandableText extends Text {
  setExpanded(): void {}
}

function container(...children: Array<Component>): Container {
  const result = new Container()
  for (const child of children) {
    result.addChild(child)
  }
  return result
}

/** The same structure as pi's UI in fullscreen mode. */
function createUi() {
  const header = new Text('header', 0, 0)
  const resources = container(new ExpandableText('[Skills]', 0, 0), new Spacer(1))
  const document = container(
    container(new Spacer(1), header, new Spacer(1), new Text('Model scope', 0, 0), new Spacer(1)),
    resources,
    container(new ExpandableText('chat', 0, 0)),
  )
  const tui = container(document, container(new Text('editor', 0, 0)))
  const lines = () => tui.render(20).map((line) => line.trim())
  return { tui, header, resources, document, lines }
}

const EXPANDED = ['', 'header', '', 'Model scope', '', '[Skills]', '', 'chat', 'editor']

void test('only the header shows until it is expanded', () => {
  const { tui, header, lines } = createUi()
  let expanded = false
  collapseDetails(tui, header, () => expanded)
  assert.deepEqual(lines(), ['', 'header', '', 'chat', 'editor'])
  expanded = true
  assert.deepEqual(lines(), EXPANDED)
  expanded = false
  assert.deepEqual(lines(), ['', 'header', '', 'chat', 'editor'])
})

void test('warnings always show, also when pi adds them later', () => {
  const { tui, header, resources, lines } = createUi()
  collapseDetails(tui, header, () => false)
  resources.addChild(new Text('[Skill warnings]', 0, 0))
  resources.addChild(new Spacer(1))
  assert.deepEqual(lines(), ['', 'header', '', '[Skill warnings]', '', 'chat', 'editor'])
})

void test('it can be undone', () => {
  const { tui, header, lines } = createUi()
  const restore = collapseDetails(tui, header, () => false)
  restore()
  assert.deepEqual(lines(), EXPANDED)
})

void test('nothing is hidden when pi nests its components differently', () => {
  const { tui, header, document, lines } = createUi()
  document.addChild(new Text('something new', 0, 0))
  const before = lines()
  collapseDetails(tui, header, () => false)
  assert.deepEqual(lines(), before)
})
