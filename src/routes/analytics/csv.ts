/*  BAJAR UNA TABLA COMO CSV (para abrirla en Excel)
 *
 *  Separado por punto y coma y con BOM: así el Excel en español la abre en columnas y con los acentos bien.
 */

const escape = (value: unknown) => {
  const text = value === null || value === undefined ? '' : String(value)
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function downloadCsv(fileName: string, header: string[], rows: unknown[][]) {
  const content = [header, ...rows].map(row => row.map(escape).join(';')).join('\r\n')
  const blob = new Blob(['﻿', content], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName.endsWith('.csv') ? fileName : `${fileName}.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
