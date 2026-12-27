/** @jsxImportSource react */
import { Section, Text, Button, Link } from '@react-email/components'
import { EmailLayout } from './components/email-layout'
import type { EmailTranslations } from '../i18n'

interface EmailVerificationProps {
  verifyUrl: string
  schoolName: string
  t: EmailTranslations
}

export function EmailVerification({ verifyUrl, schoolName, t }: EmailVerificationProps) {
  return (
    <EmailLayout schoolName={schoolName}>
      <Section style={content}>
        <Text style={title}>{t.verification.title}</Text>
        <Text style={paragraph}>{t.verification.greeting}</Text>
        <Text style={paragraph}>{t.verification.message}</Text>
        <Button href={verifyUrl} style={button}>
          {t.verification.button}
        </Button>
        <Text style={fallbackText}>
          {t.verification.fallback}{' '}
          <Link href={verifyUrl} style={fallbackLink}>{verifyUrl}</Link>
        </Text>
        <Text style={note}>{t.verification.expiry}</Text>
        <Text style={note}>{t.verification.ignore}</Text>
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
