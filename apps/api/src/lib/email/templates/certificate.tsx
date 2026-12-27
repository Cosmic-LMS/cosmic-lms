/** @jsxImportSource react */
import { Section, Text, Button } from '@react-email/components'
import { EmailLayout } from './components/email-layout'
import type { EmailTranslations } from '../i18n'

interface CertificateEmailProps {
  studentName: string
  courseName: string
  certificateCode: string
  verifyUrl: string
  schoolName: string
  t: EmailTranslations
}

export function CertificateEmail({
  studentName,
  courseName,
  certificateCode,
  verifyUrl,
  schoolName,
  t,
}: CertificateEmailProps) {
  return (
    <EmailLayout schoolName={schoolName}>
      <Section style={content}>
        <Text style={title}>{t.certificate.title}</Text>
        <Text style={paragraph}>{studentName},</Text>
        <Text style={paragraph}>{t.certificate.greeting}</Text>
        <Text style={courseText}>{courseName}</Text>
        <Text style={paragraph}>{t.certificate.message}</Text>

        <Section style={divider} />

        <Text style={verifyTitle}>{t.certificate.verifyTitle}</Text>
        <Text style={verifyMessage}>{t.certificate.verifyMessage}</Text>
        <Text style={codeText}>{certificateCode}</Text>

        <Button href={verifyUrl} style={button}>
          {t.certificate.button}
        </Button>

        <Text style={note}>{t.certificate.footer}</Text>
      </Section>
    </EmailLayout>
  )
}

const content = { padding: '32px 48px' }
const title = { fontSize: '28px', fontWeight: 'bold', color: '#1f2937', margin: '0 0 24px', textAlign: 'center' as const }
const paragraph = { fontSize: '16px', color: '#374151', lineHeight: '24px', margin: '0 0 16px' }
const courseText = { fontSize: '20px', fontWeight: '600', color: '#6366f1', margin: '8px 0 24px', textAlign: 'center' as const }
const divider = { borderTop: '1px solid #e5e7eb', margin: '24px 0' }
const verifyTitle = { fontSize: '14px', fontWeight: '600', color: '#6b7280', margin: '0 0 8px', textTransform: 'uppercase' as const }
const verifyMessage = { fontSize: '14px', color: '#6b7280', margin: '0 0 8px' }
const codeText = { fontSize: '14px', fontFamily: 'monospace', color: '#374151', backgroundColor: '#f3f4f6', padding: '8px 12px', borderRadius: '4px', margin: '0 0 16px' }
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
  marginTop: '16px',
  marginBottom: '24px',
  boxSizing: 'border-box' as const,
}
const note = { fontSize: '14px', color: '#6b7280', margin: '16px 0 0', textAlign: 'center' as const }
