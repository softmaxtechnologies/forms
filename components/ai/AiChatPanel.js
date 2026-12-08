'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/AuthProvider';
import { apiFetch } from '@/lib/api';

export default function AiChatPanel({
  formId = null,
  title = 'AI Assistant',
  placeholder = 'Ask anything…',
}) {
  const { profile, activePlan } = useAuth();
  const canUseAi = !!(profile?.isAdmin || activePlan?.features?.canUseAi);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const listRef = useRef(null);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, open]);

  const send = useCallback(async () => {
    if (!canUseAi) return;
    const text = input.trim();
    if (!text || busy) return;

    setError('');
    setInput('');
    setMessages((m) => [...m, { role: 'user', content: text }]);
    setBusy(true);

    try {
      const res = await apiFetch('/api/ai/chat', {
        method: 'POST',
        body: { message: text, formId },
      });
      setMessages((m) => [...m, { role: 'assistant', content: res.reply }]);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }, [canUseAi, input, busy, formId]);

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`ai-chat-fab ${canUseAi ? '' : 'locked'}`}
        title={
          open
            ? 'Close AI chat'
            : canUseAi
              ? 'Open Softmax AI Assistant'
              : 'Softmax AI (Upgrade plan to unlock)'
        }
        aria-label={canUseAi ? 'Toggle AI chat' : 'AI Assistant locked on current plan'}
      >
        {open ? '✕' : '🤖'}
        {!open && !canUseAi && <span className="ai-chat-lock" aria-hidden="true">🔒</span>}
      </button>

      {open && (
        <div className="ai-chat-panel" role="dialog" aria-label={title}>
          <div className="ai-chat-head">
            <b>{title}</b>
            <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="Close">
              ✕
            </button>
          </div>

          <div className="ai-chat-list" ref={listRef}>
            {!canUseAi ? (
              <div
                style={{
                  padding: '16px 14px',
                  borderRadius: 12,
                  background: 'var(--brand-soft, #f4f1ff)',
                  border: '1px solid var(--brand-ring, #ddd6fe)',
                  display: 'grid',
                  gap: 10,
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 14 }}>
                  ✨ AI Assistant requires a plan upgrade
                </div>
                <p className="muted" style={{ fontSize: 13, margin: 0 }}>
                  Your <b>{activePlan?.name || 'Free'}</b> plan does not include AI Assistant right now. Upgrade to Gold/Platinum or enable AI in Admin Console.
                </p>
                <Link href="/plans" className="btn btn-primary btn-sm" style={{ justifySelf: 'start' }}>
                  View Plans
                </Link>
              </div>
            ) : (
              <>
                {messages.length === 0 && (
                  <div className="ai-chat-empty muted">
                    {formId
                      ? 'Ask me anything about this form — fields, responses, settings, or what to improve.'
                      : 'Ask me about your forms, how the app works, or anything else.'}
                  </div>
                )}
                {messages.map((m, i) => (
                  <div key={i} className={`ai-msg ai-msg-${m.role}`}>
                    <div className="ai-msg-role">{m.role === 'user' ? 'You' : 'AI'}</div>
                    <div className="ai-msg-body">{m.content}</div>
                  </div>
                ))}
                {busy && (
                  <div className="ai-msg ai-msg-assistant">
                    <div className="ai-msg-role">AI</div>
                    <div className="ai-msg-body ai-typing">
                      <span />
                      <span />
                      <span />
                    </div>
                  </div>
                )}
                {error && (
                  <div
                    style={{
                      marginTop: 8,
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: 'var(--warn-soft, #fff6e5)',
                      color: 'var(--warn, #b45309)',
                      fontSize: 13,
                    }}
                  >
                    {error}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="ai-chat-input">
            <textarea
              className="textarea"
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={canUseAi ? placeholder : 'Upgrade plan to chat with Softmax AI…'}
              disabled={busy || !canUseAi}
            />
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={send}
              disabled={busy || !canUseAi || !input.trim()}
            >
              {busy ? '…' : 'Send'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}