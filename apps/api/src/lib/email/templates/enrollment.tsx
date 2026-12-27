/** @jsxImportSource react */
import { Section, Text, Button } from '@react-email/components'
import { EmailLayout } from './components/email-layout'
import type { EmailTranslations } from '../i18n'

interface EnrollmentProps {
  courseTitle: string
  courseUrl: string
  schoolName: string
  t: EmailTranslations
}

export function Enrollment({ courseTitle, courseUrl, schoolName, t }: EnrollmentProps) {
  return (
    <EmailLayout schoolName={schoolName}>
      <Section style={content}>
        <Text style={title}>{t.enrollment.title}</Text>
        <Text style={paragraph}>{t.enrollment.greeting}</Text>
        <Text style={paragraph}>{t.enrollment.message}</Text>
        <Text style={courseText}>{courseTitle}</Text>
        <Button href={courseUrl} style={button}>
          {t.enrollment.button}
        </Button>
        <Text style={note}>{t.enrollment.footer}</Text>
      </Section>
    </EmailLayout>
  )
}

const content = { padding: '32px 48px' }
const title = { fontSize: '24px', fontWeight: 'bold', color: '#1f2937', margin: '0 0 16px' }
const paragraph = { fontSize: '16px', color: '#374151', lineHeight: '24px', margin: '0 0 16px' }
const courseText = { fontSize: '18px', fontWeight: '600', color: '#6366f1', margin: '16px 0' }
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
const note = { fontSize: '14px', color: '#6b7280', margin: '16px 0 0' }
