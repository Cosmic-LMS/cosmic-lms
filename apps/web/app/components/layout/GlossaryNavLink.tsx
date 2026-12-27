"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BookOpen } from "lucide-react";
import { useTranslations } from "next-intl";
import { getLastActiveProfessionId, getProfessions } from "@/app/api/courses";

interface GlossaryNavLinkProps {
  onNavigate?: () => void;
  collapsed?: boolean;
}

export const GlossaryNavLink: React.FC<GlossaryNavLinkProps> = ({ onNavigate, collapsed }) => {
  const t = useTranslations("navigation");
  const pathname = usePathname();
  const router = useRouter();
  const [resolvedId, setResolvedId] = useState<number | null>(null);
  const resolving = useRef(false);

  useEffect(() => {
    let cancelled = false;
    getLastActiveProfessionId()
      .then(async (id) => {
        if (cancelled) return;
        if (id) {
          setResolvedId(id);
          return;
        }
        const profs = await getProfessions();
        if (cancelled) return;
        if (profs.length > 0 && profs[0]) setResolvedId(profs[0].id);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const href = resolvedId ? `/profession/${resolvedId}/glossary` : "#";
  const isActive = pathname.startsWith("/profession/") && pathname.includes("glossary");

  const handleClick = useCallback(
    async (e: React.MouseEvent) => {
      if (resolvedId) {
        onNavigate?.();
        return;
      }
      e.preventDefault();
      if (resolving.current) return;
      resolving.current = true;
      try {
        const id = await getLastActiveProfessionId();
        let targetId = id;
        if (!targetId) {
          const profs = await getProfessions();
          targetId = profs[0]?.id ?? null;
        }
        if (targetId) {
          setResolvedId(targetId);
          onNavigate?.();
          router.push(`/profession/${targetId}/glossary`);
        }
      } finally {
        resolving.current = false;
      }
    },
    [resolvedId, router, onNavigate],
  );

  return (
    <Link
      href={href}
      onClick={handleClick}
      title={collapsed ? t("glossary") : undefined}
      className={`w-full flex items-center ${
        collapsed ? "justify-center px-2" : "space-x-3 px-4"
      } py-2 rounded-xl transition-all duration-300 ease-out group border ${
        isActive
          ? "bg-indigo-600/20 text-indigo-300 border-indigo-500/30"
          : "text-slate-400 hover:bg-slate-800/50 hover:text-slate-200 border-transparent"
      }`}
    >
      <BookOpen
        className={`w-5 h-5 flex-shrink-0 transition-colors duration-300 ${
          isActive ? "text-indigo-400" : "text-slate-500 group-hover:text-slate-300"
        }`}
      />
      {!collapsed && <span className="font-normal text-base">{t("glossary")}</span>}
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
