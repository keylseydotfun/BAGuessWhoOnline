import React, { useEffect, useRef, useState } from 'react';
import { X, Send, MessageSquare } from 'lucide-react';
import type { ChatMessage, RosterData } from '../types';
import { useLanguage } from '../i18n/LanguageContext';
import { resolveAvatarSrc } from '../utils/profile';

interface ChatDrawerProps {
  open: boolean;
  messages: ChatMessage[];
  myId: string;
  roster: RosterData;
  onSend: (text: string) => void;
  onClose: () => void;
}

export const ChatDrawer: React.FC<ChatDrawerProps> = ({
  open,
  messages,
  myId,
  roster,
  onSend,
  onClose,
}) => {
  const { lang, t, formatSystemMessage } = useLanguage();
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [open, messages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    onSend(clean);
    setDraft('');
  };

  return (
    <aside className={`chat-drawer ${open ? 'is-open' : ''}`} aria-hidden={!open}>
      <div className="chat-drawer-header">
        <div className="chat-header-title">
          <MessageSquare size={18} />
          <span>{t('chatTitle')}</span>
        </div>
        <button
          type="button"
          className="modal-close-inline"
          onClick={onClose}
          aria-label={t('close')}
        >
          <X size={18} />
        </button>
      </div>

      <div className="chat-messages" ref={listRef}>
        {messages.length === 0 ? (
          <div className="chat-empty">{t('chatEmpty')}</div>
        ) : (
          messages.map((m) => {
            const isMine = m.senderId === myId;
            const timeStr = new Date(m.timestamp).toLocaleTimeString(
              lang === 'ja' ? 'ja-JP' : 'en-US',
              {
                hour: '2-digit',
                minute: '2-digit',
              }
            );
            if (m.system) {
              return (
                <div key={m.id} className="chat-msg is-system">
                  <span className="chat-system-text">{formatSystemMessage(m)}</span>
                  <span className="chat-time">{timeStr}</span>
                </div>
              );
            }
            return (
              <div key={m.id} className={`chat-msg ${isMine ? 'is-mine' : 'is-other'}`}>
                <div className="chat-msg-meta">
                  {m.senderAvatarId && (
                    <img
                      src={resolveAvatarSrc(m.senderAvatarId, roster)}
                      alt=""
                      className="chat-meta-avatar"
                    />
                  )}
                  <span className="chat-sender">{m.senderName}</span>
                  <span className="chat-time">{timeStr}</span>
                </div>
                <div className="chat-bubble">{m.text}</div>
              </div>
            );
          })
        )}
      </div>

      <form className="chat-input-bar" onSubmit={handleSubmit}>
        <input
          type="text"
          placeholder={t('chatPlaceholder')}
          maxLength={400}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button
          type="submit"
          className="btn btn-primary btn-icon"
          disabled={!draft.trim()}
          aria-label={t('sendLabel')}
        >
          <Send size={16} />
        </button>
      </form>
    </aside>
  );
};
