import readXlsxFile from 'read-excel-file/browser'
import { ImportError, NOT_A_RAMZOR_FILE, parseWorkbook } from './parseWorkbook'
import type { ParsedFile } from './types'

/** Reads the first sheet of an uploaded .xlsx in the browser. Nothing leaves the device here. */
export async function readFile(file: File): Promise<ParsedFile> {
  if (!/\.xlsx$/i.test(file.name)) throw new ImportError(NOT_A_RAMZOR_FILE)
  let rows: unknown[][]
  try {
    const sheets = await readXlsxFile(file)
    rows = (sheets[0]?.data ?? []) as unknown[][]
  } catch {
    throw new ImportError(NOT_A_RAMZOR_FILE)
  }
  return parseWorkbook(rows)
}
