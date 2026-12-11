/**
 * @file Full-page 5-channel realtime Community Chat (/chat).
 */

import React from 'react';
import { Link } from 'react-router-dom';
import { FolderOpen, MessageSquare, Settings } from 'lucide-react';
import { useI18n } from '../context/useI18n';
import { ChatPanel } from '../components/ChatPanel';

export const ChatView: React.FC = () => {
  const { t } = useI18n();

  return (
    <div className="space-y-4 py-2 max-w-[1360px] mx-auto">
      <div className="tyyoj-glass rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-xl bg-pink-500/15 text-pink-600 dark:text-pink-300 shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display-section text-slate-900 dark:text-white truncate">
              {t('chat.title')}
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
              {t('chat.subtitle')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link to="/media" className="tyyoj-btn-secondary px-3 py-1.5 text-xs">
            <FolderOpen className="w-3.5 h-3.5 text-pink-500" />
            <span>{t('nav.media_vault')}</span>
          </Link>
          <Link to="/settings?tab=security" className="tyyoj-btn-secondary px-3 py-1.5 text-xs">
            <Settings className="w-3.5 h-3.5" />
            <span>{t('chat.privacy_title')}</span>
          </Link>
        </div>
      </div>

      <ChatPanel mode="full" />
    </div>
  );
};

export default ChatView;
