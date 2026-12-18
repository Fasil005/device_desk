export type Profile = {
  id: number
  username: string
  email: string
  full_name: string
  department: string
  role: 'employee' | 'admin'
}

export type Device = {
  id: number
  name: string
  category: string
  description: string
  total_quantity: number
  claimed_quantity: number
  available_quantity: number
  max_per_user: number
  my_claimed_quantity: number
}

export type Claim = {
  id: number
  device_id: number
  device_name: string
  quantity: number
  created_at: string
}

function cookieValue(name: string): string | undefined {
  const item = document.cookie.split('; ').find((part) => part.startsWith(`${name}=`))
  return item ? decodeURIComponent(item.substring(name.length + 1)) : undefined
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  if (init.method && !['GET', 'HEAD', 'OPTIONS'].includes(init.method.toUpperCase())) {
    const csrf = cookieValue('csrf_access_token')
    if (csrf) headers.set('X-CSRF-TOKEN', csrf)
  }
  const response = await fetch(`/api${path}`, { ...init, headers, credentials: 'include' })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    const messages = body.messages ? Object.values(body.messages).flatMap((value) => Array.isArray(value) ? value : [value]) : []
    const detail = body.message ?? body.description ?? messages.join(' ')
    throw new Error(typeof detail === 'string' && detail ? detail : `Request failed (${response.status})`)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}
