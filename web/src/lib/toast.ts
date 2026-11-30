export type ToastKind = 'success' | 'error'

export interface ToastItem {
  id: number
  kind: ToastKind
  message: string
}

const MAX_TOASTS = 4

let nextId = 1
let items: ToastItem[] = []
const listeners = new Set<() => void>()

function publish(): void {
  listeners.forEach((listener) => listener())
}

export function subscribeToasts(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getToasts(): ToastItem[] {
  return items
}

export function dismissToast(id: number): void {
  const next = items.filter((item) => item.id !== id)
  if (next.length === items.length) return
  items = next
  publish()
}

export function clearToasts(): void {
  if (items.length === 0) return
  items = []
  publish()
}

function push(kind: ToastKind, message: string): void {
  items = [...items, { id: nextId++, kind, message }].slice(-MAX_TOASTS)
  publish()
}

export function notifySuccess(message: string): void {
  push('success', message)
}

export function notifyError(error: unknown, fallback = '操作失败，请重试'): void {
  const message = typeof error === 'string' && error.trim()
    ? error
    : error instanceof Error && error.message
      ? error.message
      : fallback
  push('error', message)
}
