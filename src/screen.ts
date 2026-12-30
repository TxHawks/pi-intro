import { visibleWidth } from '@earendil-works/pi-tui'

interface Cell {
  text: string
  style: string
}
type Row = Array<Cell | undefined>

// CSI sequence | OSC sequence | charset selection | other escape | any single character
const TOKEN =
  // oxlint-disable-next-line no-control-regex -- parses terminal output
  /\u001b\[([?>=<]?)([\d;:]*)[ -/]*([@-~])|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)|\u001b[()*+][\s\S]|\u001b([^[\]()*+])|([^\u001b])/uy

function isBlank(cell: Cell | undefined): boolean {
  return !cell || (cell.text === ' ' && cell.style === '')
}

/** The subset of a terminal that ASCII animations use: cursor movement, erasing, and SGR colors. */
export class Screen {
  private readonly cols: number
  private readonly rows: number
  private grid: Array<Row> = []
  private row = 0
  private col = 0
  private saved = { row: 0, col: 0 }
  private fg = ''
  private bg = ''
  private attributes = new Set<string>()
  private style = ''
  private pending = ''

  constructor(cols: number, rows: number) {
    this.cols = cols
    this.rows = rows
  }

  write(data: string): void {
    const input = this.pending + data
    this.pending = ''
    TOKEN.lastIndex = 0
    while (TOKEN.lastIndex < input.length) {
      const start = TOKEN.lastIndex
      const match = TOKEN.exec(input)
      if (!match) {
        // An escape sequence split across chunks. Give up on it if it never completes.
        if (input.length - start < 4096) {
          this.pending = input.slice(start)
        }
        return
      }
      const [, prefix, params, final, simple, char] = match
      if (char !== undefined) {
        this.put(char)
      } else if (final !== undefined) {
        this.control(prefix ?? '', params ?? '', final)
      } else if (simple === '7') {
        this.saveCursor()
      } else if (simple === '8') {
        this.restoreCursor()
      } else if (simple === 'c') {
        this.reset()
      }
    }
  }

  lines(): Array<string> {
    const lines = Array.from({ length: this.grid.length }, (_, row) =>
      this.line(this.grid[row] ?? []),
    )
    while (lines.length > 0 && lines.at(-1) === '') {
      lines.pop()
    }
    return lines
  }

  private line(cells: Row): string {
    let end = cells.length
    while (end > 0 && isBlank(cells[end - 1])) {
      end--
    }
    let output = ''
    let style = ''
    for (let col = 0; col < end; col++) {
      const cell = cells[col] ?? { text: ' ', style: '' }
      if (cell.style !== style) {
        output += `${style ? '\u001b[0m' : ''}${cell.style}`
        style = cell.style
      }
      output += cell.text
    }
    return style ? `${output}\u001b[0m` : output
  }

  private put(char: string): void {
    switch (char) {
      case '\n':
        // The script writes to a pipe, so no tty turns \n into \r\n.
        this.col = 0
        this.lineFeed()
        break
      case '\r':
        this.col = 0
        break
      case '\b':
        this.col = Math.max(0, this.col - 1)
        break
      case '\t':
        this.col = Math.min(this.cols - 1, (Math.floor(this.col / 8) + 1) * 8)
        break
      default:
        if (char >= ' ' && char !== '\u007f') {
          this.print(char)
        }
    }
  }

  private print(char: string): void {
    const width = visibleWidth(char)
    if (width === 0) {
      const previous = this.grid[this.row]?.[this.col - 1]
      if (previous) {
        previous.text += char
      }
      return
    }
    if (this.col + width > this.cols) {
      this.col = 0
      this.lineFeed()
    }
    const cells = this.cells(this.row)
    cells[this.col] = { text: char, style: this.style }
    if (width === 2) {
      cells[this.col + 1] = { text: '', style: this.style }
    }
    this.col += width
  }

  private control(prefix: string, params: string, final: string): void {
    if (prefix === '?') {
      if (/^(?:47|1047|1049)$/.test(params) && (final === 'h' || final === 'l')) {
        this.reset()
      }
      return
    }
    if (prefix) {
      return
    }
    if (final === 'm') {
      this.setStyle(params)
      return
    }
    const [first = 0, second = 0] = params.split(';').map(Number)
    const count = Math.max(1, first)
    switch (final) {
      case 'H':
      case 'f':
        this.moveTo(count - 1, Math.max(1, second) - 1)
        break
      case 'A':
        this.moveTo(this.row - count, this.col)
        break
      case 'B':
        this.moveTo(this.row + count, this.col)
        break
      case 'C':
        this.moveTo(this.row, this.col + count)
        break
      case 'D':
        this.moveTo(this.row, this.col - count)
        break
      case 'E':
        this.moveTo(this.row + count, 0)
        break
      case 'F':
        this.moveTo(this.row - count, 0)
        break
      case 'G':
        this.moveTo(this.row, count - 1)
        break
      case 'd':
        this.moveTo(count - 1, this.col)
        break
      case 's':
        this.saveCursor()
        break
      case 'u':
        this.restoreCursor()
        break
      case 'K':
        this.eraseLine(first)
        break
      case 'J':
        this.eraseDisplay(first)
        break
      default:
    }
  }

  private setStyle(params: string): void {
    const codes = params.split(';')
    for (let i = 0; i < codes.length; i++) {
      const code = codes[i] ?? ''
      const value = Number.parseInt(code || '0', 10)
      if (value === 0) {
        this.fg = ''
        this.bg = ''
        this.attributes.clear()
      } else if (value === 38 || value === 48) {
        // 38;5;n and 38;2;r;g;b span several codes; the colon form is a single one.
        const length = code.includes(':') ? 1 : codes[i + 1] === '2' ? 5 : 3
        const color = codes.slice(i, i + length).join(';')
        if (value === 38) {
          this.fg = color
        } else {
          this.bg = color
        }
        i += length - 1
      } else if (value < 10) {
        this.attributes.add(code)
      } else if (value === 22) {
        this.attributes.delete('1')
        this.attributes.delete('2')
      } else if (value > 22 && value < 30) {
        this.attributes.delete(String(value - 20))
      } else if (value === 39) {
        this.fg = ''
      } else if (value === 49) {
        this.bg = ''
      } else if ((value >= 30 && value < 38) || (value >= 90 && value < 98)) {
        this.fg = code
      } else if ((value >= 40 && value < 48) || (value >= 100 && value < 108)) {
        this.bg = code
      }
    }
    const active = [...this.attributes, this.fg, this.bg].filter(Boolean).join(';')
    this.style = active ? `\u001b[${active}m` : ''
  }

  private eraseLine(mode: number): void {
    const cells = this.cells(this.row)
    if (mode === 2) {
      cells.length = 0
    } else if (mode === 1) {
      for (let col = 0; col <= this.col; col++) {
        cells[col] = undefined
      }
    } else {
      cells.length = Math.min(cells.length, this.col)
    }
  }

  private eraseDisplay(mode: number): void {
    if (mode === 2) {
      this.grid = []
    } else if (mode === 1) {
      for (let row = 0; row < this.row; row++) {
        this.grid[row] = []
      }
      this.eraseLine(1)
    } else if (mode === 0) {
      this.eraseLine(0)
      this.grid.length = Math.min(this.grid.length, this.row + 1)
    }
  }

  private cells(row: number): Row {
    let cells = this.grid[row]
    while (!cells) {
      this.grid.push([])
      cells = this.grid[row]
    }
    return cells
  }

  private saveCursor(): void {
    this.saved = { row: this.row, col: this.col }
  }

  private restoreCursor(): void {
    this.moveTo(this.saved.row, this.saved.col)
  }

  private moveTo(row: number, col: number): void {
    this.row = Math.max(0, Math.min(this.rows - 1, row))
    this.col = Math.max(0, Math.min(this.cols - 1, col))
  }

  private lineFeed(): void {
    if (this.row < this.rows - 1) {
      this.row++
    } else {
      this.cells(this.row)
      this.grid.shift()
    }
  }

  private reset(): void {
    this.grid = []
    this.moveTo(0, 0)
  }
}
