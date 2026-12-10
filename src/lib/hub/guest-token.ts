import { randomBytes } from 'node:crypto'

const TOKEN_RE = /^[A-Za-z0-9_-]{32,64}$/

/** 24 случайни байта = 32 знака base64url. */
export function newGuestToken(): string {
  return randomBytes(24).toString('base64url')
}

export function isGuestToken(s: unknown): s is string {
  return typeof s === 'string' && TOKEN_RE.test(s)
}
