'use client'

const PASSWORD_RULES = [
  { key: 'minLength', test: (p: string) => p.length >= 10 },
  { key: 'lowercase', test: (p: string) => /[a-z]/.test(p) },
  { key: 'uppercase', test: (p: string) => /[A-Z]/.test(p) },
  { key: 'number', test: (p: string) => /[0-9]/.test(p) },
  { key: 'special', test: (p: string) => /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(p) },
]

export function isPasswordValid(password: string): boolean {
  return PASSWORD_RULES.every((r) => r.test(password))
}

interface PasswordChecklistProps {
  password: string
  labels: Record<string, string>
}

export function PasswordChecklist({ password, labels }: PasswordChecklistProps) {
  if (password.length === 0) return null

  return (
    <ul className="space-y-1 mt-2">
      {PASSWORD_RULES.map(({ key, test }) => {
        const ok = test(password)
        return (
          <li
            key={key}
            className={`flex items-center gap-1.5 text-xs transition-colors ${ok ? 'text-green-400' : 'text-gray-500'}`}
          >
            <span>{ok ? '✓' : '○'}</span>
            <span>{labels[key] || key}</span>
          </li>
        )
      })}
    </ul>
  )
}
