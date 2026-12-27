/** @jsxImportSource react */
import {
  Html,
  Head,
  Body,
  Container,
  Section,
  Text,
} from '@react-email/components'
import type { ReactNode } from 'react'

interface EmailLayoutProps {
  schoolName: string
  children: ReactNode
}

export function EmailLayout({ schoolName, children }: EmailLayoutProps) {
  return (
    <Html>
      <Head />
      <Body style={main}>
        <Container style={container}>
          <Section style={header}>
            <Text style={logo}>{schoolName}</Text>
          </Section>
          {children}
          <Section style={footer}>
            <Text style={footerText}>
              Powered by CosmicLMS
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  )
}

const main = {
  backgroundColor: '#f6f9fc',
  fontFamily: '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
}

const container = {
  backgroundColor: '#ffffff',
  margin: '0 auto',
  padding: '20px 0 48px',
  marginBottom: '64px',
  maxWidth: '600px',
}

const header = {
  padding: '32px 48px',
  borderBottom: '1px solid #e6ebf1',
}

const logo = {
  fontSize: '24px',
  fontWeight: 'bold',
  color: '#6366f1',
  margin: '0',
}

const footer = {
  padding: '32px 48px',
  borderTop: '1px solid #e6ebf1',
}

const footerText = {
  color: '#8898aa',
  fontSize: '12px',
  margin: '0',
}
