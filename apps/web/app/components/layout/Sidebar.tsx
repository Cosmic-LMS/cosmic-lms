"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { usePathname, useSearchParams } from "next/navigation";
import { ViewState } from "@/app/types";
import {
  LayoutDashboard,
  Library,
  User,
  Menu,
  GraduationCap,
  School,
  FileText,
  ClipboardCheck,
  GitBranch,
  MessageSquare,
  Users,
  BarChart3,
  CreditCard,
  Settings,
  LogOut,
  Globe,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { useSchoolSettings } from "@/app/contexts/SchoolSettingsContext";
import { useFeatureFlag, FEATURE_FLAG_KEYS } from "@/app/contexts/FeatureFlagsContext";
import { isCloudEditionEnabled } from "@/app/utils/load-cloud-component";
import { NavItem } from "./NavItem";
import { NavLink } from "./NavLink";
import { GlossaryNavLink } from "./GlossaryNavLink";
import { useLocaleSwitch } from "@/app/hooks/useLocaleSwitch";
import { CosmicLogoIcon, CosmicLogoText, DEFAULT_SCHOOL_NAME } from "./CosmicLogos";
import { SchoolLogoImage } from "./SchoolLogoImage";
import { PluginSlot } from "@/app/lib/plugin-slots";

const isCloudEdition = isCloudEditionEnabled();

const SIDEBAR_WIDTH_KEY = "sidebar-width";
const SIDEBAR_MIN_WIDTH = 180;
const SIDEBAR_MAX_WIDTH = 320;
const SIDEBAR_COLLAPSED_WIDTH = 72;

interface SidebarProps {
  userRoles: string[];
  isMobileMenuOpen: boolean;
  onMobileMenuToggle: () => void;
  onNavigate: (view: ViewState) => void;
  userName?: string;
  userEmail?: string;
  avatarUrl?: string | null;
  onLogout?: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  userRoles,
  isMobileMenuOpen,
  onMobileMenuToggle,
  onNavigate,
  userName = "User",
  userEmail,
  avatarUrl,
  onLogout,
  isCollapsed = false,
  onToggleCollapse,
}) => {
  const t = useTranslations();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { branding, isLoading: isBrandingLoading } = useSchoolSettings();
  const isHomeworkEnabled = useFeatureFlag(FEATURE_FLAG_KEYS.HOMEWORK);
  const [logoLoadError, setLogoLoadError] = useState(false);
  const { locale, changeLocale: handleLanguageChange } = useLocaleSwitch();
  const [isUserMenuExpanded, setIsUserMenuExpanded] = useState(false);

  // Resizable sidebar
  const [sidebarWidth, setSidebarWidth] = useState<number | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem(SIDEBAR_WIDTH_KEY);
    if (stored) {
      const w = parseInt(stored, 10);
      if (w >= SIDEBAR_MIN_WIDTH && w <= SIDEBAR_MAX_WIDTH) setSidebarWidth(w);
    }
  }, []);
  const [isResizing, setIsResizing] = useState(false);
  const [hasMounted, setHasMounted] = useState(false);
  const sidebarRef = useRef<HTMLDivElement>(null);

  // Enable transitions only after first paint
  useEffect(() => {
    requestAnimationFrame(() => setHasMounted(true));
  }, []);

  const startResize = useCallback((clientX: number) => {
    const left = sidebarRef.current?.getBoundingClientRect().left ?? 0;
    resizeOriginRef.current = left;
    setIsResizing(true);
  }, []);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    startResize(e.clientX);
  }, [startResize]);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (touch) startResize(touch.clientX);
  }, [startResize]);

  const resizeOriginRef = useRef(0);

  useEffect(() => {
    if (!isResizing) return;

    const onMove = (clientX: number) => {
      const newWidth = Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, clientX - resizeOriginRef.current));
      setSidebarWidth(newWidth);
    };

    const handleMouseMove = (e: MouseEvent) => onMove(e.clientX);
    const handleTouchMove = (e: TouchEvent) => { const t = e.touches[0]; if (t) onMove(t.clientX); };

    const handleEnd = () => {
      setIsResizing(false);
      if (sidebarRef.current) {
        const w = sidebarRef.current.offsetWidth;
        localStorage.setItem(SIDEBAR_WIDTH_KEY, String(w));
      }
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleEnd);
    document.addEventListener("touchmove", handleTouchMove);
    document.addEventListener("touchend", handleEnd);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleEnd);
      document.removeEventListener("touchmove", handleTouchMove);
      document.removeEventListener("touchend", handleEnd);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isResizing]);

  // Reset logo error state when logo URL changes
  useEffect(() => {
    setLogoLoadError(false);
  }, [branding.schoolLogo]);

  const isTeacherOrAdmin =
    userRoles.includes("admin") || userRoles.includes("teacher");
  const isAdmin = userRoles.includes("admin");

  const isViewActive = (view: ViewState): boolean => {
    const viewParam = searchParams.get("view")?.toUpperCase();
    const isDashboardPage = pathname === "/dashboard" || pathname === "/";

    if (isDashboardPage) {
      if (view === ViewState.DASHBOARD) {
        return !viewParam || viewParam === "DASHBOARD";
      }
      if (view === ViewState.LIBRARY) {
        return viewParam === "LIBRARY";
      }
      if (view === ViewState.PROFILE) {
        return viewParam === "PROFILE";
      }
      if (view === ViewState.MY_COURSES) {
        return viewParam === "MY_COURSES";
      }
    }

    if (view === ViewState.EDITOR) {
      return pathname.startsWith("/editor");
    }

    if (view === ViewState.SCHOOL_SETTINGS) {
      return pathname === "/settings/school";
    }

    return false;
  };

  const handleNavItemClick = (view: ViewState) => {
    onNavigate(view);
    if (isMobileMenuOpen) {
      onMobileMenuToggle();
    }
  };

  const handleMobileLinkClick = () => {
    if (isMobileMenuOpen) {
      onMobileMenuToggle();
    }
  };

  const renderNavigation = (collapsed?: boolean) => (
    <>
      {!collapsed && (
        <div className="text-xs font-medium text-slate-500 uppercase tracking-wider px-4 mb-2">
          {t("navigation.learning")}
        </div>
      )}
      {collapsed && <div className="my-2 mx-2 border-t border-slate-800/60" />}
      <NavItem
        href="/dashboard"
        icon={LayoutDashboard}
        label={t("navigation.dashboard")}
        isActive={isViewActive(ViewState.DASHBOARD)}
        onClick={handleMobileLinkClick}
        collapsed={collapsed}
      />
      <NavLink
        href="/library"
        icon={Library}
        label={t("navigation.exploreLibrary")}
        onNavigate={handleMobileLinkClick}
        collapsed={collapsed}
      />
      <NavLink
        href="/profile"
        icon={User}
        label={t("navigation.profileStats")}
        onNavigate={handleMobileLinkClick}
        collapsed={collapsed}
      />

      <NavLink
        href="/career"
        icon={GitBranch}
        label={t("navigation.careerPath")}
        onNavigate={handleMobileLinkClick}
        collapsed={collapsed}
      />
      <GlossaryNavLink onNavigate={handleMobileLinkClick} collapsed={collapsed} />
      {isHomeworkEnabled && (
        <NavLink
          href="/homework"
          icon={FileText}
          label={t("navigation.homework")}
          onNavigate={handleMobileLinkClick}
          collapsed={collapsed}
        />
      )}

      {isTeacherOrAdmin && (
        <>
          {!collapsed ? (
            <div className="text-xs font-medium text-slate-500 uppercase tracking-wider px-4 mb-2 mt-6">
              {t("navigation.teaching")}
            </div>
          ) : (
            <div className="my-2 mx-2 border-t border-slate-800/60" />
          )}
          <NavItem
            href="/editor"
            icon={GraduationCap}
            label={t("navigation.courseEditor")}
            isActive={isViewActive(ViewState.EDITOR)}
            onClick={handleMobileLinkClick}
            collapsed={collapsed}
          />
          {isHomeworkEnabled && (
            <NavLink
              href="/review"
              icon={ClipboardCheck}
              label={t("navigation.reviewAssignments")}
              onNavigate={handleMobileLinkClick}
              collapsed={collapsed}
            />
          )}
          <NavLink
            href="/students"
            icon={Users}
            label={t("navigation.studentManagement")}
            onNavigate={handleMobileLinkClick}
            collapsed={collapsed}
          />
          <NavLink
            href="/admin/feedback"
            icon={MessageSquare}
            label={t("navigation.feedback")}
            onNavigate={handleMobileLinkClick}
            collapsed={collapsed}
          />
        </>
      )}

      {isAdmin && (
        <>
          {!collapsed ? (
            <div className="text-xs font-medium text-slate-500 uppercase tracking-wider px-4 mb-2 mt-6">
              {t("navigation.administration")}
            </div>
          ) : (
            <div className="my-2 mx-2 border-t border-slate-800/60" />
          )}
          <NavLink
            href="/analytics"
            icon={BarChart3}
            label={t("navigation.schoolAnalytics")}
            onNavigate={handleMobileLinkClick}
            collapsed={collapsed}
          />
          <NavItem
            href="/settings/school"
            icon={School}
            label={t("navigation.schoolSettings")}
            isActive={isViewActive(ViewState.SCHOOL_SETTINGS)}
            onClick={handleMobileLinkClick}
            collapsed={collapsed}
          />
          {isCloudEdition && (
            <NavLink
              href="/settings/billing"
              icon={CreditCard}
              label={t("navigation.billing")}
              onNavigate={handleMobileLinkClick}
              collapsed={collapsed}
            />
          )}
        </>
      )}

    </>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <div
        ref={sidebarRef}
        className={`hidden md:flex relative flex-shrink-0 ${
          hasMounted && !isResizing ? "transition-[width] duration-300 ease-in-out" : ""
        } ${isCollapsed ? "md:w-[72px]" : sidebarWidth ? "" : "md:w-80"}`}
        style={!isCollapsed && sidebarWidth ? { width: sidebarWidth } : isCollapsed ? { width: SIDEBAR_COLLAPSED_WIDTH } : undefined}
      >
      <aside
        className="flex-1 flex flex-col border-r border-slate-800/60 bg-[var(--cosmic-bg)] overflow-hidden"
        data-testid="vertical-menu"
      >
        {/* Logo */}
        <Link
          href="/dashboard"
          className={`block ${isCollapsed ? "p-4" : "p-6"}`}
        >
          <div className={`flex items-center ${isCollapsed ? "justify-center" : "gap-4"}`}>
            {isBrandingLoading ? (
              /* Skeleton while loading */
              <>
                <div className={`${isCollapsed ? "w-10 h-10" : "w-12 h-12"} rounded-xl bg-slate-800 animate-pulse flex-shrink-0`} />
                {!isCollapsed && (
                  <div className="flex flex-col gap-2">
                    <div className="h-5 w-32 bg-slate-800 rounded animate-pulse" />
                    <div className="h-2.5 w-20 bg-slate-800 rounded animate-pulse" />
                  </div>
                )}
              </>
            ) : (
              <>
                {/* Icon: custom or default Cosmic icon */}
                {branding.schoolIcon ? (
                  <div className={`${isCollapsed ? "w-10 h-10" : "w-12 h-12"} rounded-xl overflow-hidden shadow-lg shadow-indigo-500/20 flex-shrink-0`}>
                    <img
                      src={branding.schoolIcon}
                      alt={branding.schoolName}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                        e.currentTarget.parentElement?.classList.add('bg-gradient-to-br', 'from-indigo-600', 'to-purple-600', 'flex', 'items-center', 'justify-center');
                      }}
                    />
                  </div>
                ) : (
                  <CosmicLogoIcon className={`${isCollapsed ? "w-10 h-10" : "w-12 h-12"} text-white flex-shrink-0 ${isCollapsed ? "" : "mt-2.5"}`} />
                )}
                {/* Text/Logo: hidden when collapsed */}
                {!isCollapsed && (
                  <>
                    {!branding.schoolIcon && branding.schoolName === DEFAULT_SCHOOL_NAME && !branding.schoolLogo ? (
                      <div className="flex flex-col">
                        <CosmicLogoText className="h-7 w-auto text-white" />
                        <p className="text-[10px] text-indigo-400 uppercase tracking-widest font-semibold mt-0.5">
                          {branding.schoolTagline}
                        </p>
                      </div>
                    ) : branding.schoolLogo && !logoLoadError ? (
                      <div className="flex flex-col">
                        <div className="h-8 overflow-hidden">
                          <SchoolLogoImage
                            src={branding.schoolLogo}
                            lightSrc={branding.schoolLogoLight}
                            alt={branding.schoolName}
                            className="h-full w-auto object-contain"
                            onError={() => setLogoLoadError(true)}
                          />
                        </div>
                        <p className="text-xs text-indigo-400 uppercase tracking-widest font-medium">
                          {branding.schoolTagline}
                        </p>
                      </div>
                    ) : (
                      <div>
                        <h1 className="font-bold text-2xl text-white">
                          {branding.schoolName}
                        </h1>
                        <p className="text-xs text-indigo-400 uppercase tracking-widest font-medium">
                          {branding.schoolTagline}
                        </p>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </Link>

        {/* Navigation */}
        <div className={`flex-1 ${isCollapsed ? "px-2" : "px-4"} py-4 space-y-2`}>
          {renderNavigation(isCollapsed)}
        </div>

        {/* Plugin slot — populated by packages/internal (school-specific) */}
        <PluginSlot name="sidebar.bottom" isCollapsed={isCollapsed} />

        {/* Divider above collapse toggle */}
        {onToggleCollapse && (
          <div className={`${isCollapsed ? 'mx-3' : 'mx-4'} mb-2 border-t border-slate-800/60`} />
        )}

        {/* Collapse toggle button */}
        {onToggleCollapse && (
          <button
            onClick={onToggleCollapse}
            className="mx-auto mb-4 p-2 text-slate-500 hover:text-slate-300 hover:bg-slate-800/50 rounded-lg transition-colors"
            title={isCollapsed ? t("navigation.expandSidebar") : t("navigation.collapseSidebar")}
          >
            {isCollapsed ? (
              <PanelLeftOpen className="w-5 h-5" />
            ) : (
              <PanelLeftClose className="w-5 h-5" />
            )}
          </button>
        )}

      </aside>

        {/* Resize handle */}
        {!isCollapsed && (
          <div
            onMouseDown={handleMouseDown}
            onTouchStart={handleTouchStart}
            className={`absolute top-0 right-0 w-1.5 h-full cursor-col-resize z-10 ${
              isResizing ? "bg-indigo-500/40" : "hover:bg-indigo-500/30"
            } transition-colors`}
          />
        )}
      </div>

      {/* Mobile Header */}
      <div className="md:hidden fixed top-0 left-0 right-0 h-16 bg-[var(--cosmic-bg)] border-b border-slate-800 z-50 flex items-center justify-between px-4">
        <Link href="/dashboard" className="flex items-center gap-2">
          {isBrandingLoading ? (
            /* Skeleton while loading */
            <>
              <div className="w-8 h-8 rounded-lg bg-slate-800 animate-pulse flex-shrink-0" />
              <div className="h-4 w-24 bg-slate-800 rounded animate-pulse" />
            </>
          ) : (
            <>
              {/* Icon: custom or default Cosmic icon */}
              {branding.schoolIcon ? (
                <div className="w-8 h-8 rounded-lg overflow-hidden flex-shrink-0">
                  <img
                    src={branding.schoolIcon}
                    alt={branding.schoolName}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                      e.currentTarget.parentElement?.classList.add('bg-indigo-600', 'flex', 'items-center', 'justify-center');
                    }}
                  />
                </div>
              ) : (
                <CosmicLogoIcon className="w-8 h-8 text-white flex-shrink-0" />
              )}
              {/* Text/Logo: Cosmic LMS logo, custom school name, or custom logo image */}
              {!branding.schoolIcon && branding.schoolName === DEFAULT_SCHOOL_NAME && !branding.schoolLogo ? (
                <CosmicLogoText className="h-4 w-auto text-white" />
              ) : branding.schoolLogo && !logoLoadError ? (
                <div className="h-5 overflow-hidden">
                  <SchoolLogoImage
                    src={branding.schoolLogo}
                    lightSrc={branding.schoolLogoLight}
                    alt={branding.schoolName}
                    className="h-full w-auto object-contain"
                    onError={() => setLogoLoadError(true)}
                  />
                </div>
              ) : (
                <span className="font-bold text-white">{branding.schoolName}</span>
              )}
            </>
          )}
        </Link>
        <div className="flex items-center gap-1">
          <button onClick={onMobileMenuToggle} className="text-slate-400 p-2">
            <Menu className="w-6 h-6" />
          </button>
        </div>
      </div>

      {/* Mobile Menu Overlay */}
      {isMobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-40 bg-[var(--cosmic-bg)] pt-20 px-4 space-y-2 overflow-y-auto pb-8">
          {/* User Section */}
          <div className="pb-2 mb-4 border-b border-slate-800">
            <button
              onClick={() => setIsUserMenuExpanded(!isUserMenuExpanded)}
              className="w-full flex items-center gap-3 px-4 py-2 rounded-lg hover:bg-slate-800/50 transition-colors"
            >
              <div className="w-10 h-10 rounded-full overflow-hidden flex-shrink-0">
                <img
                  src={avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(userName)}`}
                  alt="Avatar"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1 text-left">
                <p className="text-sm font-medium text-white truncate">{userName}</p>
                {userEmail && <p className="text-xs text-slate-400 truncate">{userEmail}</p>}
              </div>
              <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform flex-shrink-0 ${isUserMenuExpanded ? 'rotate-180' : ''}`} />
            </button>
            {isUserMenuExpanded && (
              <div className="mt-1 ml-4 space-y-1">
                <Link
                  href="/settings"
                  onClick={handleMobileLinkClick}
                  className="flex items-center gap-3 px-4 py-2 text-slate-300 hover:bg-slate-800 hover:text-white rounded-lg transition-colors text-sm"
                >
                  <Settings className="w-4 h-4" />
                  <span>{t('common.settings')}</span>
                </Link>
                <div className="flex items-center gap-3 px-4 py-2 text-sm">
                  <Globe className="w-4 h-4 text-slate-400" />
                  <div className="flex gap-1">
                    <button
                      onClick={() => handleLanguageChange('en')}
                      className={`px-3 py-1 rounded text-xs font-medium transition-colors ${locale === 'en'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      EN
                    </button>
                    <button
                      onClick={() => handleLanguageChange('ru')}
                      className={`px-3 py-1 rounded text-xs font-medium transition-colors ${locale === 'ru'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      РУ
                    </button>
                  </div>
                </div>
                <button
                  onClick={() => {
                    onLogout?.();
                    onMobileMenuToggle();
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2 text-red-300 hover:bg-red-900/20 hover:text-red-200 rounded-lg transition-colors text-sm"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{t('common.logout')}</span>
                </button>
              </div>
            )}
          </div>

          {renderNavigation()}
        </div>
      )}
    </>
  );
};
