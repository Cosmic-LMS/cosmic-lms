'use client'

import React from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { LanguageSwitcher } from './LanguageSwitcher'
import { useSchoolSettings, DEFAULT_BRANDING } from '@/app/contexts/SchoolSettingsContext'
import { isCloudEditionEnabled } from '@/app/utils/load-cloud-component'

/**
 * Determine if custom school branding should be shown.
 * Community edition shows school branding when schoolName differs from the default.
 * Cloud edition always shows generic branding on auth pages.
 */
export function shouldShowSchoolBranding(branding: { schoolName: string }, isCloud: boolean): boolean {
  return !isCloud && branding.schoolName !== DEFAULT_BRANDING.schoolName
}

interface AuthLayoutProps {
  title?: string
  subtitle?: string
  children: React.ReactNode
}

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  const t = useTranslations('common')
  const { branding } = useSchoolSettings()

  const showSchoolBranding = shouldShowSchoolBranding(branding, isCloudEditionEnabled())

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative z-10">
      <LanguageSwitcher />
      <div className="fixed inset-0 bg-cosmic-gradient pointer-events-none z-0" />

      <div className="w-full max-w-md relative z-10">
        <div className="text-center mb-8">
          <Link href="/" className="inline-block">
            {showSchoolBranding && branding.schoolLogo ? (
              <>
                <Image
                  src={branding.schoolLogo}
                  alt={branding.schoolName}
                  width={240}
                  height={64}
                  className={`h-16 w-auto mx-auto mb-2 object-contain ${branding.schoolLogoLight ? '[[data-theme=light]_&]:hidden' : ''}`}
                />
                {branding.schoolLogoLight && (
                  <Image
                    src={branding.schoolLogoLight}
                    alt={branding.schoolName}
                    width={240}
                    height={64}
                    className="hidden [[data-theme=light]_&]:block h-16 w-auto mx-auto mb-2 object-contain"
                  />
                )}
              </>
            ) :showSchoolBranding && branding.schoolIcon ? (
              <>
                <Image
                  src={branding.schoolIcon}
                  alt={branding.schoolName}
                  width={64}
                  height={64}
                  className="h-16 w-16 mx-auto mb-2 rounded-xl object-cover"
                />
                <h1 className="text-5xl font-bold mb-2 bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
                  {branding.schoolName}
                </h1>
              </>
            ) : (
              <h1 className="text-5xl font-bold mb-2 bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
                {showSchoolBranding ? branding.schoolName : t('appName')}
              </h1>
            )}
            {showSchoolBranding && branding.schoolTagline && (
              <p className="text-gray-400 text-sm">{branding.schoolTagline}</p>
            )}
          </Link>
          {!showSchoolBranding && subtitle && <p className="text-gray-400 mt-2 text-base">{subtitle}</p>}
        </div>

        <div className="relative">
          <div className="relative backdrop-blur-md bg-cosmic-bg-secondary/80 rounded-2xl p-8 border border-white/10 shadow-xl">
            <div className="relative z-10">
              {title && <h2 className="text-2xl font-semibold mb-6 text-white">{title}</h2>}
              {children}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

