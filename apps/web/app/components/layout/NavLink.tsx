"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LucideIcon } from "lucide-react";

interface NavLinkProps {
  href: string;
  icon: LucideIcon;
  label: string;
  matchExact?: boolean;
  onNavigate?: () => void;
  collapsed?: boolean;
}

export const NavLink: React.FC<NavLinkProps> = ({
  href,
  icon: Icon,
  label,
  matchExact = false,
  onNavigate,
  collapsed,
}) => {
  const pathname = usePathname();

  const isActive = matchExact ? pathname === href : pathname.startsWith(href);

  return (
    <Link
      href={href}
      onClick={onNavigate}
      title={collapsed ? label : undefined}
      className={`w-full flex items-center ${collapsed ? "justify-center px-2" : "space-x-3 px-4"} py-2 rounded-xl transition-all duration-300 ease-out group border ${
        isActive
          ? "bg-indigo-600/20 text-indigo-300 border-indigo-500/30"
          : "text-slate-400 hover:bg-slate-800/50 hover:text-slate-200 border-transparent"
      }`}
    >
      <Icon
        className={`w-5 h-5 flex-shrink-0 transition-colors duration-300 ${
          isActive ? "text-indigo-400" : "text-slate-500 group-hover:text-slate-300"
        }`}
      />
      {!collapsed && <span className="font-normal text-base">{label}</span>}
      {!collapsed && (
        <div
          className={`ml-auto w-1.5 h-1.5 rounded-full bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.8)] transition-all duration-300 ${
            isActive ? "opacity-100 scale-100" : "opacity-0 scale-0"
          }`}
        />
      )}
    </Link>
  );
};
