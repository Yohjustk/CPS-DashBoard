import { useSyncExternalStore } from 'react'

export type Co2DebugState = {
  enabled: boolean
  manualPpm: number | null
}

function readDebugEnabled(): boolean {
  if (typeof window === 'undefined') return false
  const value = new URLSearchParams(window.location.search).get('debug')
  return value !== null && value !== '0'
}

let enabled = readDebugEnabled()
let manualPpm: number | null = null
let snapshot: Co2DebugState = { enabled, manualPpm }
const listeners = new Set<() => void>()

function emit(): void {
  snapshot = { enabled, manualPpm }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): Co2DebugState {
  return snapshot
}

export function useCo2Debug(): Co2DebugState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function setCo2ManualPpm(value: number | null): void {
  manualPpm = value
  emit()
}
