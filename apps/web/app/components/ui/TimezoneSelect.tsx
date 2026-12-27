'use client'

import React, { useMemo } from 'react'

/**
 * Searchable IANA timezone picker built on a native <input> + <datalist>.
 * The browser provides the type-to-filter UX for free, and the value is always
 * a valid IANA name (validated server-side too). Falls back to a short curated
 * list if Intl.supportedValuesOf is unavailable.
 */
const FALLBACK_ZONES = [
  'UTC',
  'Europe/Moscow',
  'Europe/Kaliningrad',
  'Europe/Kiev',
  'Europe/Minsk',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Almaty',
  'Asia/Yekaterinburg',
  'Asia/Novosibirsk',
  'Asia/Vladivostok',
  'America/New_York',
  'America/Los_Angeles',
]

function getZones(): string[] {
  try {
    // @ts-ignore — supportedValuesOf is not in older TS lib typings
    const zones = Intl.supportedValuesOf?.('timeZone') as string[] | undefined
    if (zones && zones.length) return zones
  } catch {
    // ignore
  }
  return FALLBACK_ZONES
}

interface TimezoneSelectProps {
  value: string
  onChange: (tz: string) => void
  id?: string
  placeholder?: string
  className?: string
}

export function TimezoneSelect({ value, onChange, id, placeholder, className }: TimezoneSelectProps) {
  const zones = useMemo(getZones, [])
  const listId = `${id || 'tz'}-list`

  return (
    <>
      <input
        id={id}
        type="text"
        list={listId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        className={
          className ||
          'w-full px-3 py-2 bg-slate-800/50 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 transition-all'
        }
      />
      <datalist id={listId}>
        {zones.map((z) => (
          <option key={z} value={z} />
        ))}
      </datalist>
    </>
  )
}
