"use client";

import React, { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { useAuth } from "@/app/hooks/useAuth";
import { updateProfileSettings } from "@/app/api/settings";

const DISMISSED_KEY = "profile-completion-dismissed";

/** Checks if a name looks like a login/email prefix rather than a real name */
function looksLikeLogin(name: string, email: string): boolean {
  const emailPrefix = (email.split("@")[0] ?? "").toLowerCase();
  if (name.toLowerCase() === emailPrefix) return true;
  // Patterns like "iwaschenko.egor2019", "john_doe123", "user.name.2020"
  if (/[._]\d{2,}/.test(name)) return true;
  if (/^\w+[._]\w+$/.test(name) && /\d/.test(name)) return true;
  return false;
}

export const ProfileCompletionModal: React.FC = () => {
  const t = useTranslations("common.profileCompletion");
  const { userDetails, isLoading } = useAuth();
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isLoading || !userDetails) return;

    // Only show on the dashboard — avoid disrupting other flows
    if (!pathname.startsWith("/dashboard")) return;

    try {
      const dismissed = localStorage.getItem(DISMISSED_KEY);
      if (dismissed) return;
    } catch {
      // localStorage may be unavailable in WebViews / incognito
      return;
    }

    const name = userDetails.firstName || "";
    const hasLoginName = name !== "" && looksLikeLogin(name, userDetails.email);

    if (!userDetails.lastName || hasLoginName) {
      setFirstName(hasLoginName ? "" : name);
      setLastName(hasLoginName ? "" : userDetails.lastName || "");
      setIsOpen(true);
    }
  }, [userDetails, isLoading, pathname]);

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // localStorage may be unavailable in WebViews / incognito
    }
    setIsOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) return;

    setSaving(true);
    try {
      await updateProfileSettings({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
      });
      setIsOpen(false);
      window.location.reload();
    } catch {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60" onClick={dismiss} />

      <div className="relative bg-slate-900 rounded-2xl border border-slate-700 w-full max-w-md mx-4 shadow-xl">
        <form onSubmit={handleSubmit} className="p-6">
          <h2 className="text-xl font-bold text-white mb-2">{t("title")}</h2>
          <p className="text-sm text-slate-400 mb-6">{t("description")}</p>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1">
                {t("firstNameLabel")}
              </label>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder={t("firstNamePlaceholder")}
                required
                className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1">
                {t("lastNameLabel")}
              </label>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder={t("lastNamePlaceholder")}
                required
                className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
            </div>
          </div>

          <div className="flex gap-3 mt-6">
            <button
              type="button"
              onClick={dismiss}
              className="flex-1 px-4 py-2 text-sm font-medium text-slate-300 bg-slate-800 border border-slate-600 rounded-lg hover:bg-slate-700 transition-colors"
            >
              {t("later")}
            </button>
            <button
              type="submit"
              disabled={saving || !firstName.trim() || !lastName.trim()}
              className="flex-1 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? t("saving") : t("save")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
