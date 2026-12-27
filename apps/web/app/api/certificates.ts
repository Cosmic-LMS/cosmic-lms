import { authFetch } from '@/lib/auth-fetch'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'

// ============ TYPES ============

export interface CertificateSettings {
  enabled: boolean
  minProgressPercent: number
  allowStudentGeneration: boolean
  signatureType: 'text' | 'image'
  signatureText?: string | null
  signatureImageUrl?: string | null
  customLogoUrl?: string | null
}

export interface Certificate {
  id: string
  code: string
  courseId: number
  courseName: string
  studentName: string
  issuedAt: string
  progressPercent: number
  locale: string
}

export interface CertificateData {
  studentName: string
  courseName: string
  schoolName: string
  schoolLogo: string | null
  signatureType: 'text' | 'image'
  signatureText?: string
  signatureImageUrl?: string
  illustrationUrl?: string
}

export interface EligibilityResponse {
  eligible: boolean
  alreadyIssued?: boolean
  certificate?: {
    id: string
    code: string
    issuedAt: string
  }
  progress: number
  minProgress: number
  reason?: string
}

export interface VerifyResponse {
  valid: boolean
  certificate?: {
    code: string
    studentName: string
    courseName: string
    issuedAt: string
    progressPercent: number
    schoolName: string
    schoolLogo: string | null
  }
}

// ============ API FUNCTIONS ============

export async function getCertificateSettings(): Promise<CertificateSettings> {
  const response = await authFetch(`${API_URL}/certificates/settings`)

  if (!response.ok) {
    throw new Error('Failed to fetch certificate settings')
  }

  const data = await response.json()
  return data.settings
}

export async function updateCertificateSettings(
  settings: Partial<CertificateSettings>
): Promise<CertificateSettings> {
  const response = await authFetch(`${API_URL}/certificates/settings`, {
    method: 'PATCH',
    body: JSON.stringify(settings)
  })

  if (!response.ok) {
    throw new Error('Failed to update certificate settings')
  }

  const data = await response.json()
  return data.settings
}

export async function getMyCertificates(): Promise<Certificate[]> {
  const response = await authFetch(`${API_URL}/certificates/my`)

  if (!response.ok) {
    if (response.status === 401) {
      return []
    }
    throw new Error('Failed to fetch certificates')
  }

  const data = await response.json()
  return data.certificates
}

export async function checkEligibility(courseId: number): Promise<EligibilityResponse> {
  const response = await authFetch(`${API_URL}/certificates/eligibility/${courseId}`)

  if (!response.ok) {
    throw new Error('Failed to check eligibility')
  }

  return response.json()
}

export async function generateCertificate(
  courseId: number,
  locale: string = 'ru'
): Promise<{ certificate: Certificate; alreadyExisted: boolean; settings: CertificateData }> {
  const response = await authFetch(`${API_URL}/certificates/generate/${courseId}`, {
    method: 'POST',
    body: JSON.stringify({ locale })
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.error || 'Failed to generate certificate')
  }

  return response.json()
}

export async function verifyCertificate(code: string): Promise<VerifyResponse> {
  const response = await authFetch(`${API_URL}/certificates/verify/${code}`)

  if (!response.ok) {
    if (response.status === 404) {
      return { valid: false }
    }
    throw new Error('Failed to verify certificate')
  }

  return response.json()
}

export async function getCertificateData(
  courseId: number
): Promise<{ certificate: Certificate | null; data: CertificateData }> {
  const response = await authFetch(`${API_URL}/certificates/data/${courseId}`)

  if (!response.ok) {
    throw new Error('Failed to fetch certificate data')
  }

  return response.json()
}

export async function getCourseCertificates(courseId: number): Promise<Certificate[]> {
  const response = await authFetch(`${API_URL}/certificates/course/${courseId}`)

  if (!response.ok) {
    throw new Error('Failed to fetch course certificates')
  }

  const data = await response.json()
  return data.certificates
}

/**
 * Delete a certificate (admin/teacher only)
 */
export async function deleteCertificate(id: string): Promise<void> {
  const response = await authFetch(`${API_URL}/certificates/${id}`, {
    method: 'DELETE'
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.error || 'Failed to delete certificate')
  }
}

/**
 * Get certificates for a specific student (admin/teacher only)
 */
export async function getStudentCertificates(studentId: string): Promise<Certificate[]> {
  const response = await authFetch(`${API_URL}/certificates/student/${studentId}`)

  if (!response.ok) {
    throw new Error('Failed to fetch student certificates')
  }

  const data = await response.json()
  return data.certificates
}

/**
 * Manually issue a certificate to a student (admin/teacher only)
 */
export async function issueCertificate(params: {
  studentId: string
  courseId: number
  locale?: string
  bypassProgress?: boolean
}): Promise<{ certificate: Certificate; alreadyExisted: boolean; settings: CertificateData }> {
  const response = await authFetch(`${API_URL}/certificates/issue`, {
    method: 'POST',
    body: JSON.stringify({
      studentId: params.studentId,
      courseId: params.courseId,
      locale: params.locale || 'ru',
      bypassProgress: params.bypassProgress || false
    })
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.error || 'Failed to issue certificate')
  }

  return response.json()
}

/**
 * Send certificate via email (admin/teacher only)
 */
export async function sendCertificateEmail(params: {
  certificateId: string
  pdfBase64: string
  locale?: string
}): Promise<{ success: boolean }> {
  const response = await authFetch(`${API_URL}/certificates/${params.certificateId}/send`, {
    method: 'POST',
    body: JSON.stringify({
      pdfBase64: params.pdfBase64,
      locale: params.locale || 'ru'
    })
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    throw Object.assign(new Error(error.error || 'Failed to send certificate email'), {
      code: error.code as string | undefined
    })
  }

  return response.json()
}
