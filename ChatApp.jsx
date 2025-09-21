import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';

export default function ChatApp() {
  const [sessionId, setSessionId] = useState(localStorage.getItem('sessionId') || null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const endRef = useRef();

  useEffect(() => {
    localStorage.setItem('sessionId', sessionId || '');
  }, [sessionId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  async function sendMessage(e) {
    e?.preventDefault();
    if (!text.trim()) return;
    const userMsg = { role: 'user', content: text };
    setMessages(m => [...m, userMsg]);
    setText('');
    setLoading(true);
    try {
      const resp = await axios.post((import.meta.env.VITE_API_BASE || '') + '/api/chat', {
        sessionId,
        message: userMsg.content
      });
      const { reply, sessionId: sid } = resp.data;
      setSessionId(sid);
      setMessages(m => [...m, { role: 'assistant', content: reply }]);
    } catch (err) {
      console.error(err);
      setMessages(m => [...m, { role: 'assistant', content: 'Error: could not get reply.' }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="app">
      <header className="header">AI Chat (demo)</header>

      <main className="chat">
        {messages.length === 0 && <div className="hint">Say hi — ask anything.</div>}
        {messages.map((m, i) => (
          <div key={i} className={`bubble ${m.role}`}>
            <div className="content">{m.content}</div>
          </div>
        ))}
        {loading && <div className="bubble assistant"><div className="content">...</div></div>}
        <div ref={endRef} />
      </main>

      <form className="composer" onSubmit={sendMessage}>
        <input
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder="Type a message..."
          disabled={loading}
        />
        <button type="submit" disabled={loading || !text.trim()}>Send</button>
      </form>
    </div>
  );
}