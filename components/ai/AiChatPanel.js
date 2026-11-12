'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';

export default function AiChatPanel({
  formId = null,
  title = 'AI Assistant',
  placeholder = 'Ask anything…',
}) {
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
  }, [input, busy, formId]);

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
        className="ai-chat-fab"
        title={open ? 'Close AI chat' : 'Open AI chat'}
        aria-label="Toggle AI chat"
      >
        {open ? '✕' : '🤖'}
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
              <div className="alert alert-error" style={{ marginTop: 8 }}>
                {error}
              </div>
            )}
          </div>

          <div className="ai-chat-input">
            <textarea
              className="textarea"
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={placeholder}
              disabled={busy}
            />
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={send}
              disabled={busy || !input.trim()}
            >
              {busy ? '…' : 'Send'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}