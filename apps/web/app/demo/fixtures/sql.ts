/**
 * The teaching database behind the SQL block, and what it answers.
 *
 * The demo has no Postgres to talk to, so the block's two calls are answered
 * from here. The honesty problem is sharper than anywhere else in the demo: a
 * mock that returns the same rows whatever is typed teaches a visitor that SQL
 * does not matter, which is the exact opposite of the lesson.
 *
 * So the rows are real rows over a real (if tiny) table, and the query is
 * actually read: the columns asked for, the table, and the filter all have to
 * line up before rows come back. Anything else gets the error a database would
 * have given — unknown column, unknown table — or, for a query too far outside
 * what a fixture can honestly evaluate, a plain statement that the demo runs
 * queries in the browser and this one needs a real server.
 */
import type { Locale } from '@/constants/locales'
import type { SqlQueryResult } from '@/app/types'
import { DEMO_DATABASE_SLUG } from './course'

interface Customer {
  id: number
  name: string
  city: string
  signed_up_at: string
}

const CUSTOMERS: Customer[] = [
  { id: 1, name: 'Ana Duarte', city: 'Lisbon', signed_up_at: '2025-11-04' },
  { id: 2, name: 'Marek Nowak', city: 'Warsaw', signed_up_at: '2025-11-19' },
  { id: 3, name: 'Ravi Menon', city: 'Lisbon', signed_up_at: '2026-01-08' },
  { id: 4, name: 'Elin Haugen', city: 'Oslo', signed_up_at: '2026-01-27' },
  { id: 5, name: 'Sofia Ricci', city: 'Lisbon', signed_up_at: '2026-02-15' },
  { id: 6, name: 'Tomás Alves', city: 'Porto', signed_up_at: '2026-03-02' },
]

const COLUMNS: Record<keyof Customer, string> = {
  id: 'integer',
  name: 'text',
  city: 'text',
  signed_up_at: 'date',
}

export function demoDatabaseInfo(locale: Locale) {
  return {
    id: 'demo-db',
    name: locale === 'ru' ? 'Демо-магазин' : 'Demo shop',
    slug: DEMO_DATABASE_SLUG,
    description:
      locale === 'ru'
        ? 'Одна таблица customers: id, name, city, signed_up_at.'
        : 'A single customers table: id, name, city, signed_up_at.',
    maxRows: 100,
  }
}

/* ---------------- Reading a query well enough to be honest ---------------- */

interface ParsedQuery {
  columns: string[] | '*'
  table: string
  whereColumn?: string
  whereValue?: string
}

/**
 * A deliberately small parser: SELECT ... FROM ... [WHERE col = 'value'].
 * Anything more elaborate is refused rather than guessed at, because a wrong
 * guess here shows a student the wrong result for a query they wrote correctly.
 */
function parse(raw: string): ParsedQuery | null {
  const query = raw.trim().replace(/;+\s*$/, '').replace(/\s+/g, ' ')
  const match = query.match(
    /^select (.+?) from ([a-z_][a-z0-9_]*)(?: where ([a-z_][a-z0-9_]*) *= *'([^']*)')?$/i
  )
  if (!match) return null

  const [, columnPart, table, whereColumn, whereValue] = match
  const columns =
    columnPart!.trim() === '*'
      ? '*'
      : columnPart!.split(',').map((column) => column.trim().toLowerCase())

  return { columns, table: table!.toLowerCase(), whereColumn: whereColumn?.toLowerCase(), whereValue }
}

function unsupported(locale: Locale): SqlQueryResult {
  return {
    success: false,
    error:
      locale === 'ru'
        ? 'Демо выполняет запросы прямо в браузере и понимает только SELECT … FROM … WHERE столбец = \'значение\'. На настоящей платформе запрос уходит в реальную базу.'
        : "The demo runs queries in the browser and understands only SELECT … FROM … WHERE column = 'value'. On the real platform the query goes to an actual database.",
  }
}

export function runDemoQuery(
  rawQuery: string,
  expectedQuery: string | undefined,
  locale: Locale
): SqlQueryResult {
  const parsed = parse(rawQuery)
  if (!parsed) return unsupported(locale)

  if (parsed.table !== 'customers') {
    return {
      success: false,
      error: `relation "${parsed.table}" does not exist`,
    }
  }

  const requested = parsed.columns === '*' ? (Object.keys(COLUMNS) as (keyof Customer)[]) : parsed.columns
  const unknown = (requested as string[]).find((column) => !(column in COLUMNS))
  if (unknown) {
    return { success: false, error: `column "${unknown}" does not exist` }
  }

  if (parsed.whereColumn && !(parsed.whereColumn in COLUMNS)) {
    return { success: false, error: `column "${parsed.whereColumn}" does not exist` }
  }

  const filtered = CUSTOMERS.filter((customer) => {
    if (!parsed.whereColumn) return true
    return String(customer[parsed.whereColumn as keyof Customer]) === parsed.whereValue
  })

  const rows = filtered.map((customer) => {
    const row: Record<string, unknown> = {}
    for (const column of requested as (keyof Customer)[]) row[column] = customer[column]
    return row
  })

  const expected = expectedQuery ? parse(expectedQuery) : null
  const isCorrect = expected !== null && sameQuery(parsed, expected)

  return {
    success: true,
    rows,
    rowCount: rows.length,
    fields: (requested as (keyof Customer)[]).map((column) => ({
      name: column,
      dataType: COLUMNS[column],
    })),
    // A number, not a stopwatch: the query never touched a database, and a
    // fabricated 0ms would be the one figure a reader might quote back.
    executionTimeMs: 3,
    maxRows: 100,
    validation: expectedQuery
      ? {
          isCorrect,
          message: isCorrect
            ? locale === 'ru'
              ? 'Запрос верный.'
              : 'That is the query.'
            : locale === 'ru'
              ? 'Запрос выполнился, но отвечает не на тот вопрос — перечитайте задание.'
              : 'The query ran, but it answers a different question — read the task again.',
        }
      : undefined,
  }
}

/** Same columns (order aside), same table, same filter. */
function sameQuery(left: ParsedQuery, right: ParsedQuery): boolean {
  if (left.table !== right.table) return false
  if (left.whereColumn !== right.whereColumn) return false
  if (left.whereValue !== right.whereValue) return false

  if (left.columns === '*' || right.columns === '*') return left.columns === right.columns
  if (left.columns.length !== right.columns.length) return false
  return [...left.columns].sort().join() === [...right.columns].sort().join()
}
