'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Send, X } from 'lucide-react';
import { getTelegramLinkStatus } from '@/app/api/settings';

const STORAGE_KEY = 'tg_promo_dismissed';

export const TelegramPromoBanner: React.FC = () => {
  const t = useTranslations('notifications.telegramPromo');
  const router = useRouter();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (localStorage.getItem(STORAGE_KEY) === '1') return;

    getTelegramLinkStatus()
      .then((status) => {
        if (status.botConfigured && !status.connected) {
          setVisible(true);
        }
      })
      .catch(() => {});
  }, []);

  if (!visible) return null;

  return (
    <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-[#2AABEE]/30 bg-[#2AABEE]/5 mb-4">
      <Send className="w-5 h-5 text-[#2AABEE] flex-shrink-0" />
      <button
        onClick={() => router.push('/settings#telegram-connect')}
        className="flex-1 text-left text-sm"
      >
        <span className="font-medium text-white">{t('title')}</span>
        <span className="text-slate-400 ml-1.5">{t('message')}</span>
      </button>
      <button
        onClick={() => {
          localStorage.setItem(STORAGE_KEY, '1');
          setVisible(false);
        }}
        className="text-slate-600 hover:text-slate-400 transition-colors flex-shrink-0 p-1"
        aria-label="Dismiss"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
