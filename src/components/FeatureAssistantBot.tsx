'use client';

import { useState } from 'react';
import type { AppFeatureEntry, AssistantActionTarget } from '@/lib/types';

interface FeatureAssistantBotProps {
  onExecuteAction: (target: AssistantActionTarget) => void;
}

interface BotChatItem {
  id: string;
  role: 'user' | 'bot';
  text: string;
  matches?: AppFeatureEntry[];
  isAiPowered?: boolean;
}

const QUICK_SEARCHES = [
  'Code visualizer',
  'Change panel colors',
  'Sun / moon dark mode',
  'Any coding problem',
  'Weekly reviews',
];

export function FeatureAssistantBot({
  onExecuteAction,
}: FeatureAssistantBotProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<BotChatItem[]>([
    {
      id: 'welcome',
      role: 'bot',
      text: 'Hi! Ask me to find or explain any feature inside this app — like the Code Visualizer, manual panel colors, Sun/Moon theme toggle, Boundary Replay, or Learning Reviews.',
    },
  ]);

  async function submitQuery(textToSend: string) {
    const trimmed = textToSend.trim();
    if (!trimmed || isLoading) return;

    const userMsg: BotChatItem = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setQuery('');
    setIsLoading(true);

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: trimmed }),
      });
      const data = (await res.json()) as {
        reply?: string;
        matches?: AppFeatureEntry[];
        isAiPowered?: boolean;
        error?: string;
      };

      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          role: 'bot',
          text:
            data.reply ||
            data.error ||
            'Could not find that feature. Try searching "visualizer", "colors", or "reviews".',
          matches: data.matches,
          isAiPowered: data.isAiPowered,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          role: 'bot',
          text: 'Network error reaching the Feature Search Assistant. Use the sidebar to jump directly to any section.',
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="fab-assistant"
        aria-expanded={isOpen}
        aria-label="Open AI Feature Search Assistant"
        onClick={() => setIsOpen((o) => !o)}
      >
        <span aria-hidden="true">✦</span>
        <span>{isOpen ? 'Close Guide' : 'AI Feature Search'}</span>
      </button>

      {isOpen && (
        <section
          className="assistant-drawer"
          aria-label="AI App Feature Search Chatbot"
        >
          <div className="assistant-header">
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.96rem' }}>
                AI Feature Search Assistant
              </div>
              <div style={{ fontSize: '0.76rem', opacity: 0.9 }}>
                Search &amp; jump to any feature in the app
              </div>
            </div>
            <button
              type="button"
              className="sidebar-close-btn"
              style={{
                display: 'inline-flex',
                background: 'rgba(255,255,255,0.18)',
                color: '#ffffff',
                borderColor: 'rgba(255,255,255,0.35)',
              }}
              aria-label="Close AI Feature Search Assistant"
              onClick={() => setIsOpen(false)}
            >
              ✕
            </button>
          </div>

          <div className="assistant-body">
            <div className="example-chips" style={{ margin: 0 }}>
              {QUICK_SEARCHES.map((item) => (
                <button
                  key={item}
                  type="button"
                  className="example-chip"
                  style={{ minHeight: '32px', fontSize: '0.76rem' }}
                  onClick={() => void submitQuery(item)}
                >
                  {item}
                </button>
              ))}
            </div>

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`message-bubble ${
                  msg.role === 'user'
                    ? 'message-bubble--learner'
                    : 'message-bubble--tutor'
                }`}
                style={{ padding: '0.65rem 0.8rem', fontSize: '0.86rem' }}
              >
                <div>{msg.text}</div>
                {msg.matches && msg.matches.length > 0 && (
                  <div
                    className="btn-group"
                    style={{ marginTop: '0.5rem', gap: '0.35rem' }}
                  >
                    {msg.matches.map(
                      (m) =>
                        m.actionTarget &&
                        m.actionLabel && (
                          <button
                            key={m.id}
                            type="button"
                            className="example-chip example-chip--selected"
                            style={{ minHeight: '32px', fontSize: '0.76rem' }}
                            onClick={() => {
                              onExecuteAction(m.actionTarget!);
                            }}
                          >
                            {m.actionLabel} →
                          </button>
                        )
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          <form
            className="assistant-footer"
            onSubmit={(e) => {
              e.preventDefault();
              void submitQuery(query);
            }}
          >
            <input
              type="text"
              className="composer-input"
              style={{ minHeight: '40px', fontSize: '0.86rem' }}
              placeholder="Search any app feature..."
              aria-label="Search app features"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button
              type="submit"
              className="btn btn-primary"
              style={{ minHeight: '40px', padding: '0.4rem 0.85rem' }}
              disabled={isLoading || !query.trim()}
            >
              {isLoading ? '...' : 'Ask'}
            </button>
          </form>
        </section>
      )}
    </>
  );
}
