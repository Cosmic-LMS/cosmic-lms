'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Bell, CheckCircle, AlertCircle, XCircle, Info, Send, CheckCheck, X } from 'lucide-react';
import {
  getNotifications,
  markAsRead,
  markAllAsRead,
  Notification,
} from '@/app/api/notifications';

interface NotificationsPopoverProps {
  className?: string;
}

export const NotificationsPopover: React.FC<NotificationsPopoverProps> = ({ className }) => {
  const t = useTranslations();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [telegramPromo, setTelegramPromo] = useState(false);
  const [telegramPromoDismissed, setTelegramPromoDismissed] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 60000);
    return () => clearInterval(interval);
  }, []);

  const fetchNotifications = async () => {
    setIsLoading(true);
    try {
      const data = await getNotifications();
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
      setTelegramPromo(data.telegramPromo ?? false);
      if (data.telegramPromo) {
        setTelegramPromoDismissed(localStorage.getItem('tg_promo_dismissed') === '1');
      }
    } catch (error) {
      console.error('Failed to fetch notifications:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleNotificationClick = async (notification: Notification) => {
    if (!notification.isRead) {
      await markAsRead(notification.id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === notification.id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    }

    setIsOpen(false);
    if (notification.link) {
      router.push(notification.link);
    }
  };

  const handleMarkRead = async (e: React.MouseEvent, notification: Notification) => {
    e.stopPropagation();
    if (notification.isRead) return;
    await markAsRead(notification.id);
    setNotifications((prev) =>
      prev.map((n) => (n.id === notification.id ? { ...n, isRead: true } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
  };

  const handleMarkAllRead = async () => {
    await markAllAsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
  };

  const getNotificationIcon = (notification: Notification) => {
    if (notification.icon === 'telegram' || notification.type === 'telegram_promo') {
      return <Send className="w-5 h-5 text-[#2AABEE]" />;
    }

    switch (notification.type) {
      case 'homework_passed':
        return <CheckCircle className="w-5 h-5 text-emerald-400" />;
      case 'homework_rework':
        return <AlertCircle className="w-5 h-5 text-orange-400" />;
      case 'homework_failed':
        return <XCircle className="w-5 h-5 text-red-400" />;
      default:
        return <Info className="w-5 h-5 text-indigo-400" />;
    }
  };

  const getNotificationStyle = (notification: Notification) => {
    if (notification.type === 'telegram_promo') {
      return 'border-l-[#2AABEE] bg-[#2AABEE]/5';
    }

    switch (notification.type) {
      case 'homework_passed':
        return 'border-l-emerald-500 bg-emerald-500/5';
      case 'homework_rework':
        return 'border-l-orange-500 bg-orange-500/5';
      case 'homework_failed':
        return 'border-l-red-500 bg-red-500/5';
      default:
        return 'border-l-indigo-500 bg-indigo-500/5';
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return t('notifications.justNow');
    if (diffMins < 60) return t('notifications.minutesAgo', { count: diffMins });
    if (diffHours < 24) return t('notifications.hoursAgo', { count: diffHours });
    if (diffDays < 7) return t('notifications.daysAgo', { count: diffDays });
    return date.toLocaleDateString();
  };

  const resolveText = (key: string, params?: Record<string, string | number>) => {
    if (!key.startsWith('notifications.')) return key;
    return t(key, params);
  };

  const renderNotificationContent = (notification: Notification) => {
    const data = notification.data || {};

    return (
      <>
        <p className="text-sm font-medium text-white">
          {resolveText(notification.titleKey)}
        </p>
        <p className="text-sm text-slate-400 mt-0.5">
          {resolveText(notification.messageKey, {
            projectTitle: (data.projectTitle as string) || '',
            score: (data.score as number) ?? 0,
          })}
        </p>
        {data.courseTitle ? (
          <p className="text-xs text-slate-500 mt-1">
            {data.courseTitle as string} &middot; {formatDate(notification.createdAt)}
          </p>
        ) : (
          <p className="text-xs text-slate-500 mt-1">
            {formatDate(notification.createdAt)}
          </p>
        )}
      </>
    );
  };

  const hasUnread = notifications.some((n) => !n.isRead);

  return (
    <div className={`relative ${className || ''}`} ref={menuRef}>
      {/* Bell Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative text-slate-400 hover:text-white transition-colors p-2 rounded-lg hover:bg-slate-800/50"
        aria-label={t('notifications.title')}
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full border-2 border-slate-950" />
        )}
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div className="fixed inset-x-0 top-16 mx-2 sm:absolute sm:inset-x-auto sm:top-auto sm:mx-0 sm:right-0 sm:mt-2 sm:w-96 bg-[var(--cosmic-bg-card)] border border-slate-800 rounded-xl shadow-xl z-50 overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-800 bg-[var(--cosmic-bg)]/50 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">{t('notifications.title')}</h3>
            <div className="flex items-center gap-2">
              {hasUnread && (
                <button
                  onClick={handleMarkAllRead}
                  className="text-xs text-slate-400 hover:text-slate-300 transition-colors flex items-center gap-1 cursor-pointer"
                  title={t('notifications.markAllRead')}
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                </button>
              )}
              {unreadCount > 0 && (
                <span className="text-xs text-slate-400">
                  {t('notifications.count', { count: unreadCount })}
                </span>
              )}
            </div>
          </div>

          {/* Notifications List */}
          <div className="max-h-96 overflow-y-auto">
            {isLoading && notifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-slate-500 text-sm">
                {t('common.loading')}
              </div>
            ) : notifications.length === 0 && (!telegramPromo || telegramPromoDismissed) ? (
              <div className="px-4 py-8 text-center">
                <Bell className="w-10 h-10 text-slate-600 mx-auto mb-2" />
                <p className="text-slate-500 text-sm">{t('notifications.empty')}</p>
              </div>
            ) : (
              <div className="py-2">
                {telegramPromo && !telegramPromoDismissed && (
                  <div className="flex items-stretch border-l-2 border-l-[#2AABEE] bg-[#2AABEE]/5 hover:bg-[#2AABEE]/10 transition-colors">
                    <button
                      onClick={() => {
                        setIsOpen(false);
                        router.push('/settings#telegram-connect');
                      }}
                      className="flex-1 px-4 py-3 text-left"
                    >
                      <div className="flex gap-3">
                        <div className="flex-shrink-0 mt-0.5">
                          <Send className="w-5 h-5 text-[#2AABEE]" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-white">{t('notifications.telegramPromo.title')}</p>
                          <p className="text-sm text-slate-400 mt-0.5">{t('notifications.telegramPromo.message')}</p>
                        </div>
                      </div>
                    </button>
                    <button
                      onClick={() => {
                        localStorage.setItem('tg_promo_dismissed', '1');
                        setTelegramPromoDismissed(true);
                      }}
                      className="px-3 text-slate-600 hover:text-slate-400 transition-colors flex-shrink-0"
                      aria-label="Dismiss"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                {notifications.map((notification) => (
                  <button
                    key={notification.id}
                    onClick={() => handleNotificationClick(notification)}
                    className={`w-full px-4 py-3 text-left hover:bg-slate-800/50 transition-colors border-l-2 ${getNotificationStyle(notification)} ${
                      notification.isRead ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="flex gap-3">
                      <div className="flex-shrink-0 mt-0.5">
                        {getNotificationIcon(notification)}
                      </div>
                      <div className="flex-1 min-w-0">
                        {renderNotificationContent(notification)}
                      </div>
                      {!notification.isRead && (
                        <div
                          className="flex-shrink-0 mt-0.5 cursor-pointer"
                          onClick={(e) => handleMarkRead(e, notification)}
                        >
                          <CheckCircle className="w-4 h-4 text-slate-500 hover:text-slate-300 transition-colors" />
                        </div>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
          {notifications.length > 0 && (
            <div className="px-4 py-2 border-t border-slate-800 bg-[var(--cosmic-bg)]/50">
              <button
                onClick={() => {
                  setIsOpen(false);
                  router.push('/homework');
                }}
                className="text-xs text-indigo-400 hover:text-indigo-300 transition-colors"
              >
                {t('notifications.viewAll')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
