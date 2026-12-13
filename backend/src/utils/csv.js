import { parse } from 'csv-parse/sync';
import { HttpError } from '../errors.js';

export const MAX_ROWS = 20000;

/** Returns the values of the `email` column. */
export function readEmailColumn(buffer) {
  let rows;
  try {
    rows = parse(buffer, { bom: true, skip_empty_lines: true, relax_column_count: false });
  } catch {
    throw new HttpError(400, 'The CSV file is malformed');
  }
  if (rows.length === 0) throw new HttpError(400, 'The CSV file is empty');

  const [header, ...data] = rows;
  const column = header.findIndex((name) => name.trim().toLowerCase() === 'email');
  if (column === -1) throw new HttpError(400, 'The CSV needs a header column named "email"');
  if (data.length === 0) throw new HttpError(400, 'The CSV file has no data rows');
  if (data.length > MAX_ROWS) throw new HttpError(413, `Upload at most ${MAX_ROWS} rows at a time`);
  return data.map((row) => row[column]);
}
