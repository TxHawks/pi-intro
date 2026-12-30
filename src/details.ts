import { Container } from '@earendil-works/pi-tui'
import type { Component } from '@earendil-works/pi-tui'

/** Stands in for one of pi's containers and shows only some of its children. */
class FilteredContainer extends Container {
  readonly original: Container
  private readonly filter: (children: Array<Component>) => Array<Component>

  constructor(original: Container, filter: (children: Array<Component>) => Array<Component>) {
    super()
    this.original = original
    this.filter = filter
  }

  override render(width: number): ReadonlyArray<string> {
    this.children = this.filter(this.original.children)
    return super.render(width)
  }

  /** Also reaches the hidden children, so they follow theme changes. */
  override invalidate(): void {
    this.original.invalidate()
  }
}

/**
 * Hides what pi shows below the header (model scope, context files, skills, prompts, extensions)
 * until the user expands it. Warnings stay visible. Returns a function that undoes it.
 *
 * pi has no API for this, so it relies on how pi nests its components: a document that contains the
 * header's container, the loaded resources and the chat. If that ever changes, nothing is hidden.
 */
export function collapseDetails(
  tui: Pick<Container, 'children'>,
  header: Component,
  isExpanded: () => boolean,
): () => void {
  const document = tui.children
    .filter(isContainer)
    .find(({ children: [first] }) => isContainer(first) && first.children.includes(header))
  const [headerContainer, resources] = document?.children ?? []
  if (document?.children.length !== 3 || !isContainer(headerContainer) || !isContainer(resources)) {
    return () => {}
  }

  const standIns = [
    // The model scope comes after the header and a blank line
    new FilteredContainer(headerContainer, (children) =>
      isExpanded() ? children : children.slice(0, children.indexOf(header) + 2),
    ),
    new FilteredContainer(resources, (children) =>
      isExpanded() ? children : withoutLists(children),
    ),
  ]
  document.children.splice(0, 2, ...standIns)

  return () => {
    for (const standIn of standIns) {
      const index = document.children.indexOf(standIn)
      if (index !== -1) {
        document.children[index] = standIn.original
      }
    }
  }
}

function isContainer(component: Component | undefined): component is Container {
  return component !== undefined && 'children' in component && Array.isArray(component.children)
}

/** Warnings come after the lists. Only lists can be expanded, and a blank line follows each. */
function withoutLists(children: Array<Component>): Array<Component> {
  const lastList = children.findLastIndex((child) => 'setExpanded' in child)
  return lastList === -1 ? children : children.slice(lastList + 2)
}
