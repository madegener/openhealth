import { NextResponse, type NextRequest } from 'next/server'
import { adminPath, cookieName, lifetime, login, logout } from '@/server/survey-admin'

export async function POST(request: NextRequest) {
  const site = process.env.OPENHEALTH_SITE_URL?.trim()
  const origin = site ? new URL(site) : new URL(request.nextUrl.protocol + '//' + request.headers.get('host'))
  const secure = origin.protocol === 'https:'
  if (request.headers.get('origin') !== origin.origin ||
      (!secure && !['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname))) {
    return new Response(null, { status: 403 })
  }
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/x-www-form-urlencoded')
    return new Response(null, { status: 415 })
  const size = Number(request.headers.get('content-length'))
  if (!Number.isSafeInteger(size) || size <= 0 || size > 4096) return new Response(null, { status: 400 })

  const form = await request.formData()
  const leaving = form.get('action') === 'logout'
  const previous = request.cookies.get(cookieName)?.value
  const result = leaving ? { token: '' } : login(String(form.get('password') ?? ''))
  const response = new NextResponse(null, {
    status: 303,
    headers: {
      Location: adminPath + ('error' in result ? '?fehler=' + result.error : ''),
      'Cache-Control': 'private, no-store',
    },
  })
  if ('error' in result) return response
  logout(previous)
  response.cookies.set(cookieName, result.token, {
    path: adminPath, httpOnly: true, secure, sameSite: 'strict', maxAge: leaving ? 0 : lifetime,
  })
  return response
}
