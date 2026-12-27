'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import { useSchoolSettings } from '@/app/contexts/SchoolSettingsContext';

const DISMISS_KEY = (id: string) => `announcement_dismissed:${id}`;

function isLive(startsAt: string, endsAt: string, now: number): boolean {
  const start = Date.parse(startsAt);
  const end = Date.parse(endsAt);
  return !Number.isNaN(start) && !Number.isNaN(end) && now >= start && now <= end;
}

/**
 * School announcement from tenant metadata (sales, launches). Shows itself at
 * startsAt and hides at endsAt, re-checking every minute; dismissal is remembered
 * per announcement id, so a new announcement shows up again.
 */
export const AnnouncementBanner: React.FC = () => {
  const t = useTranslations('notifications.announcement');
  const { branding } = useSchoolSettings();
  const announcement = branding.announcement;
  const [now, setNow] = useState<number | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!announcement) return;
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reading browser storage after mount
      setDismissed(localStorage.getItem(DISMISS_KEY(announcement.id)) === '1');
    } catch {
      // storage unavailable — just show the banner
    }
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(interval);
  }, [announcement]);

  if (!announcement || dismissed || now === null) return null;
  if (!isLive(announcement.startsAt, announcement.endsAt, now)) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY(announcement.id), '1');
    } catch {
      // ignore
    }
    setDismissed(true);
  };

  return (
    <div
      data-testid="announcement-banner"
      data-announcement-id={announcement.id}
      className="relative flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-3.5 pr-10 rounded-xl border border-indigo-500/30 bg-gradient-to-r from-indigo-500/15 via-purple-500/10 to-pink-500/10 mb-6"
    >
      <Sparkles className="hidden sm:block w-5 h-5 text-indigo-400 flex-shrink-0" />
      <div className="flex-1 min-w-0 text-sm">
        <span className="font-semibold text-white">{announcement.title}</span>
        {announcement.text && <span className="text-slate-300 ml-1.5">{announcement.text}</span>}
      </div>
      {announcement.ctaUrl && (
        <a
          href={announcement.ctaUrl}
          target="_blank"
          rel="noopener"
          data-testid="announcement-cta"
          className="inline-flex items-center justify-center gap-1.5 self-start sm:self-auto px-4 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-medium transition-colors flex-shrink-0"
        >
          {announcement.ctaLabel || t('cta')}
          <ArrowRight className="w-4 h-4" />
        </a>
      )}
      <button
        onClick={dismiss}
        data-testid="announcement-dismiss"
        className="absolute top-2.5 right-2.5 text-slate-500 hover:text-slate-300 transition-colors p-1"
        aria-label={t('dismiss')}
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
