/**
 * @file Global portaled floating chat widget (Scenic Twilight Glass) stacked safely
 * alongside ActivePvpFloatingCard and hidden on /chat or unauthenticated views.
 */

import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MessageSquare, X } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { useSocketRoom } from '../utils/realtime';
import {
  CHAT_UNREAD_UPDATED_EVENT,
  CHAT_WIDGET_OPEN_EVENT,
  type ChatBootstrapResponse,
} from '../utils/chat';
import { Portal } from './Portal';
import { ChatPanel } from './ChatPanel';

export const FloatingChatWidget: React.FC = () => {
  const { token, user } = useAuth();
  const { t } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState(false);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [pvpCardMounted, setPvpCardMounted] = useState(false);

  const isHiddenRoute =
    location.pathname.startsWith('/chat') || location.pathname.startsWith('/pvp/match/');

  useEffect(() => {
    const checkPvpCard = () => {
      setPvpCardMounted(Boolean(document.querySelector('[data-testid="active-pvp-floating-card"]')));
    };
    checkPvpCard();
    const observer = new MutationObserver(checkPvpCard);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onUnread = (ev: Event) => {
      const custom = ev as CustomEvent<{ unread_total?: number }>;
      if (typeof custom.detail?.unread_total === 'number') {
        setUnreadTotal(custom.detail.unread_total);
      }
    };
    const onOpenWidget = () => {
      if (!isHiddenRoute) setIsOpen(true);
    };
    window.addEventListener(CHAT_UNREAD_UPDATED_EVENT, onUnread);
    window.addEventListener(CHAT_WIDGET_OPEN_EVENT, onOpenWidget);
    return () => {
      window.removeEventListener(CHAT_UNREAD_UPDATED_EVENT, onUnread);
      window.removeEventListener(CHAT_WIDGET_OPEN_EVENT, onOpenWidget);
    };
  }, [isHiddenRoute]);

  useEffect(() => {
    if (!token || !user) return;
    let active = true;
    fetch('/api/v2/chat/bootstrap', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active || !json) return;
        const data = (json?.data || json) as Partial<ChatBootstrapResponse>;
        if (typeof data.unread_total === 'number') {
          setUnreadTotal(data.unread_total);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token, user, location.pathname]);

  useSocketRoom(token && user?.id ? `chat:user:${user.id}` : null, token, {
    chat_message_created: () => {
      if (!isOpen) {
        setUnreadTotal((prev) => prev + 1);
      }
    },
  });

  if (!token || !user || isHiddenRoute) {
    return null;
  }

  const posClass = pvpCardMounted
    ? 'fixed bottom-5 left-4 sm:left-6 z-[64]'
    : 'fixed bottom-5 right-4 sm:right-6 z-[64]';

  return (
    <Portal>
      <div className={posClass}>
        {isOpen ? (
          <div
            data-testid="floating-chat-window"
            className="w-[calc(100vw-2rem)] sm:w-[400px] shadow-2xl"
          >
            <ChatPanel
              mode="widget"
              onMinimize={() => setIsOpen(false)}
              onOpenFullChat={() => {
                setIsOpen(false);
                navigate('/chat');
              }}
            />
          </div>
        ) : (
          <button
            type="button"
            data-testid="floating-chat-toggle-btn"
            aria-label={t('chat.widget_toggle_aria')}
            onClick={() => setIsOpen(true)}
            className="relative inline-flex items-center gap-2 px-4 py-2.5 rounded-full tyyoj-glass-modal border border-pink-500/35 shadow-xl hover:scale-[1.03] active:scale-[0.98] transition text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
          >
            <MessageSquare className="w-4 h-4 text-pink-500" />
            <span>{t('nav.chat')}</span>
            {unreadTotal > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-pink-600 text-white font-mono text-[10px] leading-none">
                {unreadTotal > 99 ? '99+' : unreadTotal}
              </span>
            )}
          </button>
        )}

        {isOpen && (
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label={t('chat.minimize')}
            className="sr-only"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>
    </Portal>
  );
};
