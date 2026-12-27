'use client'

import React, { createContext, useContext, useCallback, useSyncExternalStore } from 'react'

// ── Slot Registry ───────────────────────────────────────────────────

export type SlotId =
  | 'layout.fab'
  | 'homework.precheck'
  | 'task.precheck'
  | 'sidebar.bottom'
  | 'lesson.actions'
  | 'lesson.block.actions'

type SlotEntry = {
  component: React.ComponentType<any>
  priority: number
}

const slotRegistry = new Map<SlotId, SlotEntry[]>()
let version = 0
const listeners = new Set<() => void>()

function notify() {
  version++
  listeners.forEach(fn => fn())
}

/**
 * Register a component into a named slot.
 * Higher priority = rendered first. Default priority = 0.
 */
export function registerSlot(
  id: SlotId,
  component: React.ComponentType<any>,
  priority = 0,
) {
  const entries = slotRegistry.get(id) || []
  entries.push({ component, priority })
  entries.sort((a, b) => b.priority - a.priority)
  slotRegistry.set(id, entries)
  notify()
}

/**
 * Unregister all components from a slot.
 */
export function clearSlot(id: SlotId) {
  slotRegistry.delete(id)
  notify()
}

// ── PluginSlot Component ────────────────────────────────────────────

function useSlotVersion(): number {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => version,
    () => version,
  )
}

/**
 * Renders all components registered for the given slot.
 * If no components are registered, renders nothing (or fallback).
 */
export function PluginSlot({
  name,
  fallback,
  ...props
}: {
  name: SlotId
  fallback?: React.ReactNode
} & Record<string, any>) {
  useSlotVersion() // re-render on registry changes

  const entries = slotRegistry.get(name)
  if (!entries || entries.length === 0) {
    return <>{fallback ?? null}</>
  }

  return (
    <>
      {entries.map((entry, i) => {
        const Component = entry.component
        return <Component key={i} {...props} />
      })}
    </>
  )
}

// ── Provider Slot ───────────────────────────────────────────────────

type ProviderComponent = React.ComponentType<{ children: React.ReactNode }>

const providerRegistry: ProviderComponent[] = []

/**
 * Register a provider that wraps the entire app.
 */
export function registerProvider(provider: ProviderComponent) {
  providerRegistry.push(provider)
  notify()
}

/**
 * Wraps children with all registered plugin providers.
 */
export function PluginProviders({ children }: { children: React.ReactNode }) {
  useSlotVersion()

  let result: React.ReactNode = children
  // Apply providers from last to first (innermost first)
  for (let i = providerRegistry.length - 1; i >= 0; i--) {
    const Provider = providerRegistry[i]!
    result = React.createElement(Provider, null, result)
  }
  return <>{result}</>
}
