import { NextRequest } from 'next/server'
import { proxyCloud } from '../../_proxy'

export function POST(request: NextRequest) {
  return proxyCloud(request, '/auth/switch-school', { auth: true })
}
