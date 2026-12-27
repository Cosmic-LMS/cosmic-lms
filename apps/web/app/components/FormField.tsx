import React from 'react'

interface FormFieldProps {
  id: string
  label: string
  type?: string
  value: string
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  required?: boolean
  placeholder?: string
  minLength?: number
  hint?: string
  children?: React.ReactNode
}

export function FormField({
  id,
  label,
  type = 'text',
  value,
  onChange,
  required = false,
  placeholder,
  minLength,
  hint,
  children,
}: FormFieldProps) {
  return (
    <div className="mb-4">
      <label htmlFor={id} className="block text-sm font-medium mb-2 text-gray-300">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={onChange}
        required={required}
        minLength={minLength}
        className="w-full px-4 py-3 backdrop-blur-sm bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-indigo-500/50 focus:bg-white/8 focus:ring-1 focus:ring-indigo-500/30 text-white placeholder:text-gray-500 transition-all duration-200"
        placeholder={placeholder}
      />
      {hint && (
        <p className="mt-1.5 text-xs text-gray-500">{hint}</p>
      )}
      {children}
    </div>
  )
}

