import { writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { app, dialog, type BrowserWindow } from 'electron'
import { REPORT_CSV_HEADER, REPORT_CSV_NAME } from '../shared/reports'
import { testReportCsvPath } from './testKnobs'

// Reports' Export CSV (docs/plans/2026-11-new-features-plan.md, feature 8; ADR-0084). The window
// writes the CSV (shared/reports.ts reportCsv), with the network names it shows; this asks where to
// save it and saves it. Nothing is written until the user picks a place, so the Downloads folder is
// only ever where the dialog starts.

/** A year of days for a few networks is well under this; anything larger isn't a report. */
const MAX_CSV_BYTES = 4 * 1024 * 1024

/** Asks where to save `csv`, then saves it. Null when the user cancels. */
export async function saveReportCsv(
  window: BrowserWindow | null,
  csv: unknown
): Promise<{ fileName: string } | null> {
  if (
    typeof csv !== 'string' ||
    !csv.startsWith(REPORT_CSV_HEADER) ||
    Buffer.byteLength(csv) > MAX_CSV_BYTES
  ) {
    throw new Error('That report couldn’t be exported.')
  }
  let target = testReportCsvPath()
  if (!target) {
    const options: Electron.SaveDialogOptions = {
      title: 'Export Report',
      defaultPath: join(app.getPath('downloads'), REPORT_CSV_NAME),
      buttonLabel: 'Export',
      filters: [{ name: 'CSV', extensions: ['csv'] }],
      properties: ['createDirectory', 'showOverwriteConfirmation']
    }
    const result = window
      ? await dialog.showSaveDialog(window, options)
      : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return null
    target = /\.csv$/i.test(result.filePath) ? result.filePath : `${result.filePath}.csv`
  }
  try {
    await writeFile(target, csv, 'utf8')
  } catch (error) {
    console.error('[mergelane] failed to export the report', error)
    throw new Error('The report couldn’t be saved there. Choose another folder.')
  }
  return { fileName: basename(target) }
}
