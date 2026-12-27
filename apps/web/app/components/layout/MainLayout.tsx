"use client";

import React, { useState, useEffect } from "react";
import { ViewState } from "@/app/types";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { ProfileCompletionModal } from "../ProfileCompletionModal";

const SIDEBAR_COLLAPSED_KEY = "sidebar-collapsed";

interface MainLayoutProps {
  children: React.ReactNode;
  currentView?: ViewState;
  onNavigate: (view: ViewState) => void;
  userName?: string;
  userEmail?: string;
  userRoles?: string[];
  avatarUrl?: string | null;
  onLogout?: () => void;
  contentClassName?: string;
  contentInnerClassName?: string;
}

export const MainLayout: React.FC<MainLayoutProps> = ({
  children,
  onNavigate,
  userName = "Commander",
  userEmail,
  userRoles = [],
  avatarUrl,
  onLogout,
  contentClassName,
  contentInnerClassName,
}) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isAutoCollapsed, setIsAutoCollapsed] = useState(false);

  useEffect(() => {
    if (localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true") {
      setIsSidebarCollapsed(true);
    }
  }, []);

  // Auto-collapse sidebar on screens narrower than xl (1280px)
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1279px)");
    const handler = (e: MediaQueryListEvent | MediaQueryList) => {
      setIsAutoCollapsed(e.matches);
    };
    handler(mq);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const effectiveCollapsed = isAutoCollapsed || isSidebarCollapsed;

  const handleToggleSidebar = () => {
    // If auto-collapsed, don't allow manual expand
    if (isAutoCollapsed) return;
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      return next;
    });
  };

  const contentWrapperClass =
    contentClassName || "flex-1 overflow-y-auto p-4 md:p-8 scroll-smooth";
  const innerWrapperClass = contentInnerClassName || "max-w-7xl mx-auto";

  return (
    <div className="cosmic-sky min-h-screen bg-[var(--cosmic-bg)] flex overflow-hidden">
      <ProfileCompletionModal />
      <Sidebar
        userRoles={userRoles}
        isMobileMenuOpen={isMobileMenuOpen}
        onMobileMenuToggle={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        onNavigate={onNavigate}
        userName={userName}
        userEmail={userEmail}
        avatarUrl={avatarUrl}
        onLogout={onLogout}
        isCollapsed={effectiveCollapsed}
        onToggleCollapse={isAutoCollapsed ? undefined : handleToggleSidebar}
      />

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden relative md:static pt-16 md:pt-0">
        <TopBar
          userName={userName}
          userEmail={userEmail}
          userRoles={userRoles}
          avatarUrl={avatarUrl}
          onLogout={onLogout}
        />

        {/* View Content */}
        <div className={contentWrapperClass}>
          <div className={innerWrapperClass}>{children}</div>
        </div>
      </main>
    </div>
  );
};
