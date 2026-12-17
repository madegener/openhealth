import type { NextRequest } from 'next/server'
import { cookieName, readEntries } from '@/server/survey-admin'
import { groups, reportCsv } from '@/server/survey-report'

export function GET(request: NextRequest) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' })
  const entries = readEntries(request.cookies.get(cookieName)?.value)
  if (!entries) return new Response('Bitte erneut anmelden.', { status: 401, headers })
  const params = request.nextUrl.searchParams
  const type = params.get('typ')
  const group = params.get('gruppe') || 'alle'
  if ((type !== 'antworten' && type !== 'kontakte') || !groups.some(([id]) => id === group))
    return new Response(null, { status: 400, headers })
  headers.set('Content-Type', 'text/csv; charset=utf-8')
  headers.set('Content-Disposition', 'attachment; filename="openhealth-' + type + '-' + new Date().toISOString().slice(0, 10) + '.csv"')
  return new Response(reportCsv(entries, type === 'kontakte', group), { headers })
}
