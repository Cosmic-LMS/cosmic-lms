import nodemailer from 'nodemailer'
import type { Transporter } from 'nodemailer'
import { EmailProvider, EmailOptions, EmailResult } from './types'
import type { TenantMetadata } from '../../metadata'

export interface SMTPProviderOptions {
  /**
   * Verify the server's TLS certificate. Leave unset to follow the deployment
   * default (see resolveSmtpRejectUnauthorized). Callers that must never talk
   * to an unverified server (cloud region mail) pass `true` explicitly.
   */
  rejectUnauthorized?: boolean
}

/**
 * Certificates are verified by default. A self-hosted install whose mail
 * server uses a self-signed certificate can opt out with
 * SMTP_TLS_REJECT_UNAUTHORIZED=false; an explicit option always wins over env.
 */
export function resolveSmtpRejectUnauthorized(
  override?: boolean,
  env: Record<string, string | undefined> = process.env
): boolean {
  if (typeof override === 'boolean') return override
  return env.SMTP_TLS_REJECT_UNAUTHORIZED?.trim().toLowerCase() !== 'false'
}

export class SMTPProvider implements EmailProvider {
  name = 'smtp'
  private transporter: Transporter

  constructor(smtpConfig: NonNullable<TenantMetadata['smtp']>, options: SMTPProviderOptions = {}) {
    this.transporter = nodemailer.createTransport({
      host: smtpConfig.host,
      port: smtpConfig.port,
      secure: smtpConfig.secure,
      auth: {
        user: smtpConfig.user,
        pass: smtpConfig.password, // already decrypted
      },
      // AWS SES and other providers compatibility
      requireTLS: true, // Force TLS/STARTTLS
      tls: {
        rejectUnauthorized: resolveSmtpRejectUnauthorized(options.rejectUnauthorized),
      },
      // Connection pooling
      pool: true,
      maxConnections: 5,
      maxMessages: 100,
      // Timeouts
      connectionTimeout: 30000, // 30 seconds
      greetingTimeout: 30000,
      socketTimeout: 60000, // 60 seconds
      // Retry logic
      logger: false, // Disable verbose logging
      debug: false,
    })
  }

  async send(options: EmailOptions): Promise<EmailResult> {
    const maxRetries = 2
    let lastError: Error | unknown

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const info = await this.transporter.sendMail({
          from: options.from,
          to: options.to,
          subject: options.subject,
          html: options.html,
          attachments: options.attachments?.map(att => ({
            filename: att.filename,
            content: att.content,
            contentType: att.contentType,
          })),
        })

        return {
          success: true,
          messageId: info.messageId,
        }
      } catch (error) {
        lastError = error

        // If it's the last attempt, don't retry
        if (attempt === maxRetries) {
          break
        }

        // Wait before retry (exponential backoff)
        const delay = Math.min(1000 * Math.pow(2, attempt), 5000)
        await new Promise(resolve => setTimeout(resolve, delay))
      }
    }

    return {
      success: false,
      error: lastError instanceof Error ? lastError.message : 'Unknown error',
    }
  }

  async verify(): Promise<boolean> {
    try {
      await this.transporter.verify()
      return true
    } catch (error) {
      console.error('SMTP verification failed:', error)
      return false
    }
  }
}
