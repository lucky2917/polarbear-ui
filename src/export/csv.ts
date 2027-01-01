export type Cell = string | number | undefined

// A spreadsheet runs a cell that starts with one of these as a formula; a leading quote keeps it text.
const FORMULA = /^[=+\-@\t\r]/

function cell(value: Cell): string {
  if (value === undefined) return ''
  if (typeof value === 'number') return String(value)
  const text = FORMULA.test(value) ? `'${value}` : value
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export const toCsv = (head: string[], rows: Cell[][]): string => [head, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')

/** Paise as plain rupees, so a spreadsheet can add them up. */
export const rupeeCell = (paise: number | undefined): Cell => (paise === undefined ? undefined : paise / 100)

export function saveCsv(name: string, csv: string): void {
  // Excel reads UTF-8 only when the file starts with the byte order mark.
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}
