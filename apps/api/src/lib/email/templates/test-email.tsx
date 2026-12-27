/** @jsxImportSource react */
import { Section, Text } from '@react-email/components'
import { EmailLayout } from './components/email-layout'
import type { EmailTranslations } from '../i18n'

interface TestEmailProps {
  schoolName: string
  t: EmailTranslations
}

export function TestEmail({ schoolName, t }: TestEmailProps) {
  return (
    <EmailLayout schoolName={schoolName}>
      <Section style={content}>
        <Text style={title}>{t.test.title}</Text>
        <Text style={paragraph}>{t.test.message}</Text>
        <Text style={paragraph}>{t.test.configured}</Text>
        <Text style={note}>{t.test.footer}</Text>
      </Section>
    </EmailLayout>
  )
}

const content = { padding: '32px 48px' }
const title = { fontSize: '24px', fontWeight: 'bold', color: '#1f2937', margin: '0 0 16px' }
const paragraph = { fontSize: '16px', color: '#374151', lineHeight: '24px', margin: '0 0 16px' }
const note = { fontSize: '14px', color: '#6b7280', margin: '16px 0 0' }
