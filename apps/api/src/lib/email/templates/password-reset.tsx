/** @jsxImportSource react */
import { Section, Text, Button, Link } from '@react-email/components'
import { EmailLayout } from './components/email-layout'
import type { EmailTranslations } from '../i18n'

interface PasswordResetProps {
  resetUrl: string
  schoolName: string
  t: EmailTranslations
}

export function PasswordReset({ resetUrl, schoolName, t }: PasswordResetProps) {
  return (
    <EmailLayout schoolName={schoolName}>
      <Section style={content}>
        <Text style={title}>{t.passwordReset.title}</Text>
        <Text style={paragraph}>{t.passwordReset.greeting}</Text>
        <Text style={paragraph}>{t.passwordReset.message}</Text>
        <Button href={resetUrl} style={button}>
          {t.passwordReset.button}
        </Button>
        <Text style={fallbackText}>
          {t.passwordReset.fallback}{' '}
          <Link href={resetUrl} style={fallbackLink}>{resetUrl}</Link>
        </Text>
        <Text style={note}>{t.passwordReset.expiry}</Text>
        <Text style={note}>{t.passwordReset.ignore}</Text>
      </Section>
    </EmailLayout>
  )
}

const content = { padding: '32px 48px' }
const title = { fontSize: '24px', fontWeight: 'bold', color: '#1f2937', margin: '0 0 16px' }
const paragraph = { fontSize: '16px', color: '#374151', lineHeight: '24px', margin: '0 0 16px' }
const button = {
  backgroundColor: '#6366f1',
  borderRadius: '8px',
  color: '#fff',
  fontSize: '16px',
  fontWeight: 'bold',
  textDecoration: 'none',
  textAlign: 'center' as const,
  display: 'inline-block',
  width: '100%',
  padding: '14px 24px',
  marginTop: '24px',
  marginBottom: '24px',
  boxSizing: 'border-box' as const,
}
const note = { fontSize: '14px', color: '#6b7280', margin: '8px 0' }
const fallbackText = { fontSize: '13px', color: '#6b7280', margin: '0 0 16px', wordBreak: 'break-all' as const }
const fallbackLink = { color: '#6366f1', textDecoration: 'underline' }
