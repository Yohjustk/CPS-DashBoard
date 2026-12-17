import { useSyncExternalStore } from 'react'

export type Pm25DebugState = {
  enabled: boolean
  manualValue: number | null
}

function readDebugEnabled(): boolean {
  if (typeof window === 'undefined') return false
  const value = new URLSearchParams(window.location.search).get('debug')
  return value !== null && value !== '0'
}

let enabled = readDebugEnabled()
let manualValue: number | null = null
let snapshot: Pm25DebugState = { enabled, manualValue }
const listeners = new Set<() => void>()

function emit(): void {
  snapshot = { enabled, manualValue }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): Pm25DebugState {
  return snapshot
}

export function usePm25Debug(): Pm25DebugState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function setPm25ManualValue(value: number | null): void {
  manualValue = value
  emit()
}
