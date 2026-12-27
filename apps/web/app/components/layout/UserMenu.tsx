'use client';

import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { LogOut, Settings, Globe, ChevronDown, ChevronRight, Building2, Check, Loader2, Plus, Moon, Sun, Monitor } from 'lucide-react';
import { useTheme } from '@/app/hooks/useTheme';
import type { ThemePreference } from '@/app/lib/theme';
import { loadCloudComponent, isCloudEditionEnabled } from '@/app/utils/load-cloud-component';
import { useAuth } from '@/app/hooks/useAuth';
import { useLocaleSwitch } from '@/app/hooks/useLocaleSwitch';

// Load cloud components dynamically
const JoinSchoolModal = loadCloudComponent('settings/JoinSchoolModal');

interface SchoolInfo {
  id: string;
  slug: string;
  schoolName: string;
  schoolIcon?: string | null;
  schoolTagline?: string;
}

interface UserMenuProps {
  userName: string;
  userEmail?: string;
  userRoles?: string[];
  avatarUrl?: string | null;
  onLogout?: () => void;
  onSettings?: () => void;
  compact?: boolean;
}

export const UserMenu: React.FC<UserMenuProps> = ({
  userName,
  userEmail,
  userRoles: _userRoles = [],
  avatarUrl,
  onLogout,
  onSettings: _onSettings,
  compact = false,
}) => {
  const t = useTranslations();
  const [isOpen, setIsOpen] = useState(false);
  const { locale, changeLocale: handleLanguageChange } = useLocaleSwitch();
  const { theme, changeTheme } = useTheme();
  const themeOptions: { value: ThemePreference; label: string; Icon: typeof Moon }[] = [
    { value: 'dark', label: t('common.themeDark'), Icon: Moon },
    { value: 'light', label: t('common.themeLight'), Icon: Sun },
    { value: 'system', label: t('common.themeSystem'), Icon: Monitor },
  ];
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [schools, setSchools] = useState<SchoolInfo[]>([]);
  const [loadingSchools, setLoadingSchools] = useState(false);
  const [showSchoolsSubmenu, setShowSchoolsSubmenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const isCloudMode = isCloudEditionEnabled();

  // Get user data from auth for cloud features
  const { userDetails } = useAuth();
  const userId = userDetails?.id;
  const authEmail = userDetails?.email || userEmail;
  const currentTenantId = userDetails?.tenantId;
  // Determine userType from roles - if only 'student' role, it's a student
  const userType: 'staff' | 'student' =
    userDetails?.roles?.length === 1 && userDetails?.roles[0] === 'student'
      ? 'student'
      : 'staff';

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleJoinSchool = async (tenantSlug: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const response = await fetch('/api/cloud/auth/join-school', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include', // Send auth cookie
        body: JSON.stringify({
          tenantSlug, // Only send tenantSlug - userId/email/userType come from auth token
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        return { success: false, error: data.error || 'Failed to join school' };
      }

      // Staff joins are pending admin approval (202): nothing new to show yet
      if (!data.pending) {
        // Reload to refresh user's school list
        setTimeout(() => window.location.reload(), 1000);
      }
      return { success: true };
    } catch {
      return { success: false, error: 'Network error' };
    }
  };

  const verifyTenant = async (slug: string): Promise<{ exists: boolean; tenant?: SchoolInfo }> => {
    try {
      const response = await fetch(`/api/cloud/auth/tenant/${slug}`);
      const data = await response.json();
      return data;
    } catch {
      return { exists: false };
    }
  };

  // Fetch user's schools
  const fetchSchools = async () => {
    setLoadingSchools(true);
    try {
      const response = await fetch('/api/cloud/auth/my-schools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include', // Send auth cookie - email/userType come from token
        body: JSON.stringify({}), // Body required for POST but data comes from token
      });
      const data = await response.json();
      if (data.schools) {
        setSchools(data.schools);
      }
    } catch (error) {
      console.error('Failed to fetch schools:', error);
    } finally {
      setLoadingSchools(false);
    }
  };

  // Switch to another school
  const handleSwitchSchool = async (tenantId: string) => {
    if (tenantId === currentTenantId) {
      setShowSchoolsSubmenu(false);
      return;
    }

    try {
      const response = await fetch('/api/cloud/auth/switch-school', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include', // Send auth cookie - email/userType come from token
        body: JSON.stringify({
          tenantId, // Only send tenantId - email/userType come from auth token
        }),
      });

      if (response.ok) {
        // Reload to apply new session with new token
        window.location.reload();
      }
    } catch (error) {
      console.error('Failed to switch school:', error);
    }
  };

  // Fetch schools when submenu is opened
  useEffect(() => {
    if (showSchoolsSubmenu && schools.length === 0 && !loadingSchools) {
      fetchSchools();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showSchoolsSubmenu]);

  return (
    <div className="relative" ref={menuRef}>
      {/* User Profile Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={compact
          ? "flex items-center p-1"
          : "flex items-center space-x-3 px-4 py-2 rounded-lg bg-[var(--cosmic-bg-card)]/50 border border-slate-800 hover:bg-slate-800 transition-colors group"
        }
        data-testid="user-menu-trigger"
      >
        <div className={`${compact ? 'w-8 h-8' : 'w-8 h-8 ring-2 ring-cyan-400/50'} rounded-full overflow-hidden`}>
          <img
            src={avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(userName)}`}
            alt="Avatar"
            className="w-full h-full object-cover"
          />
        </div>
        {!compact && (
          <>
            <span className="hidden sm:block text-sm font-medium text-white truncate max-w-[120px]">{userName}</span>
            <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          </>
        )}
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-56 bg-[var(--cosmic-bg-card)] border border-slate-800 rounded-xl shadow-xl z-50 overflow-hidden">
          {/* User Info Header */}
          <div className="px-4 py-3 border-b border-slate-800 bg-[var(--cosmic-bg)]/50">
            <p className="text-sm font-medium text-white truncate">{userName}</p>
            {userEmail && <p className="text-xs text-slate-400 truncate">{userEmail}</p>}
          </div>

          {/* Menu Items */}
          <div className="py-2">
            <Link
              href="/settings"
              onClick={() => setIsOpen(false)}
              className="w-full flex items-center space-x-3 px-4 py-2 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors text-sm"
              data-testid="user-menu-settings"
            >
              <Settings className="w-4 h-4" />
              <span>{t('common.settings')}</span>
            </Link>

            {/* Schools - Cloud Edition only */}
            {isCloudMode && (
              <div className="relative">
                <button
                  onClick={() => {
                    setShowSchoolsSubmenu(!showSchoolsSubmenu);
                  }}
                  className="w-full flex items-center justify-between px-4 py-2 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors text-sm"
                >
                  <div className="flex items-center space-x-3">
                    <Building2 className="w-4 h-4" />
                    <span>{t('common.schools')}</span>
                  </div>
                  <ChevronRight className={`w-4 h-4 transition-transform ${showSchoolsSubmenu ? 'rotate-90' : ''}`} />
                </button>

                {/* Schools Submenu */}
                {showSchoolsSubmenu && (
                  <div className="bg-slate-800/50 border-y border-slate-700">
                    {loadingSchools ? (
                      <div className="px-4 py-3 flex items-center gap-2 text-slate-400 text-sm">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        {t('common.loading')}
                      </div>
                    ) : (
                      <>
                        {/* School list */}
                        {schools.map((school) => (
                          <button
                            key={school.id}
                            onClick={() => handleSwitchSchool(school.id)}
                            className={`w-full flex items-center gap-3 px-4 py-2 text-sm transition-colors ${
                              school.id === currentTenantId
                                ? 'bg-indigo-500/10 text-indigo-400'
                                : 'text-slate-300 hover:bg-slate-700 hover:text-white'
                            }`}
                          >
                            {school.schoolIcon ? (
                              <img
                                src={school.schoolIcon}
                                alt={school.schoolName}
                                className="w-5 h-5 rounded object-cover"
                              />
                            ) : (
                              <div className="w-5 h-5 rounded bg-slate-600 flex items-center justify-center text-xs font-bold">
                                {school.schoolName.charAt(0).toUpperCase()}
                              </div>
                            )}
                            <span className="flex-1 text-left truncate">{school.schoolName}</span>
                            {school.id === currentTenantId && (
                              <Check className="w-4 h-4 text-indigo-400" />
                            )}
                          </button>
                        ))}

                        {/* Join another school button */}
                        <button
                          onClick={() => {
                            setShowJoinModal(true);
                            setIsOpen(false);
                            setShowSchoolsSubmenu(false);
                          }}
                          className="w-full flex items-center gap-3 px-4 py-2 text-slate-400 hover:bg-slate-700 hover:text-white transition-colors text-sm border-t border-slate-700"
                        >
                          <Plus className="w-4 h-4" />
                          <span>{t('common.joinAnotherSchool')}</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Language Switcher */}
            <div className="border-t border-slate-800 mt-2 pt-2">
              <div className="px-4 py-2 text-xs text-slate-500 font-medium flex items-center gap-2">
                <Globe className="w-3 h-3" />
                {t('common.language')}
              </div>
              <div className="flex gap-1 px-4 pb-2">
                <button
                  onClick={() => handleLanguageChange('en')}
                  className={`flex-1 px-2 py-1 rounded text-xs font-medium transition-colors ${locale === 'en'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                >
                  EN
                </button>
                <button
                  onClick={() => handleLanguageChange('ru')}
                  className={`flex-1 px-2 py-1 rounded text-xs font-medium transition-colors ${locale === 'ru'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                >
                  РУ
                </button>
              </div>
            </div>

            {/* Theme Switcher */}
            <div className="border-t border-slate-800 mt-2 pt-2">
              <div className="px-4 py-2 text-xs text-slate-500 font-medium flex items-center gap-2">
                <Sun className="w-3 h-3" />
                {t('common.theme')}
              </div>
              <div className="flex gap-1 px-4 pb-2" role="radiogroup" aria-label={t('common.theme')}>
                {themeOptions.map(({ value, label, Icon }) => (
                  <button
                    key={value}
                    role="radio"
                    aria-checked={theme === value}
                    aria-label={label}
                    title={label}
                    onClick={() => changeTheme(value)}
                    className={`flex-1 flex items-center justify-center px-2 py-1.5 rounded transition-colors ${theme === value
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={() => {
                onLogout?.();
                setIsOpen(false);
              }}
              className="w-full flex items-center space-x-3 px-4 py-2 text-red-300 hover:bg-red-900/20 hover:text-red-200 transition-colors text-sm border-t border-slate-800 mt-2 pt-2"
              data-testid="user-menu-logout"
            >
              <LogOut className="w-4 h-4" />
              <span>{t('common.logout')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Join School Modal - Cloud Edition (rendered in portal) */}
      {isCloudMode && showJoinModal && typeof document !== 'undefined' && createPortal(
        <JoinSchoolModal
          isOpen={showJoinModal}
          onClose={() => setShowJoinModal(false)}
          onJoin={handleJoinSchool}
          verifyTenant={verifyTenant}
          labels={{
            title: t('common.joinSchoolModal.title'),
            description: t('common.joinSchoolModal.description'),
            schoolIdLabel: t('common.joinSchoolModal.schoolIdLabel'),
            schoolIdPlaceholder: t('common.joinSchoolModal.schoolIdPlaceholder'),
            checking: t('common.joinSchoolModal.checking'),
            notFound: t('common.joinSchoolModal.notFound'),
            found: t('common.joinSchoolModal.found'),
            joinButton: t('common.joinSchoolModal.joinButton'),
            cancelButton: t('common.joinSchoolModal.cancelButton'),
            successMessage: t('common.joinSchoolModal.successMessage'),
            errorMessage: t('common.joinSchoolModal.errorMessage'),
          }}
        />,
        document.body
      )}
    </div>
  );
};
