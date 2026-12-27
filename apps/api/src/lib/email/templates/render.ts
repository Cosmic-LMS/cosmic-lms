import { render } from '@react-email/render'
import { createElement } from 'react'
import { EmailVerification } from './email-verification'
import { PasswordReset } from './password-reset'
import { PasswordSetup } from './password-setup'
import { Enrollment } from './enrollment'
import { TestEmail } from './test-email'
import { CertificateEmail } from './certificate'

export async function renderEmailVerification(props: React.ComponentProps<typeof EmailVerification>) {
  return render(createElement(EmailVerification, props))
}

export async function renderPasswordReset(props: React.ComponentProps<typeof PasswordReset>) {
  return render(createElement(PasswordReset, props))
}

export async function renderPasswordSetup(props: React.ComponentProps<typeof PasswordSetup>) {
  return render(createElement(PasswordSetup, props))
}

export async function renderEnrollment(props: React.ComponentProps<typeof Enrollment>) {
  return render(createElement(Enrollment, props))
}

export async function renderTestEmail(props: React.ComponentProps<typeof TestEmail>) {
  return render(createElement(TestEmail, props))
}

export async function renderCertificateEmail(props: React.ComponentProps<typeof CertificateEmail>) {
  return render(createElement(CertificateEmail, props))
}
