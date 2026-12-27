export interface EmailAttachment {
  filename: string
  content: Buffer | string
  contentType?: string
}

export interface EmailOptions {
  to: string
  subject: string
  html: string
  from?: string
  attachments?: EmailAttachment[]
}

export interface EmailResult {
  success: boolean
  messageId?: string
  error?: string
}

export interface EmailProvider {
  name: string
  send(options: EmailOptions): Promise<EmailResult>
}
