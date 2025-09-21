// server/index.js
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const axios = require('axios');
const rateLimit = require('express-rate-limit');
const { v4: uuidv4 } = require('uuid');

require('dotenv').config();

const app = express();
app.use(helmet());
app.use(express.json());

app.use(cors({
  origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173'
}));

const limiter = rateLimit({
  windowMs: 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX || '30'),
  standardHeaders: true,
  legacyHeaders: false
});
app.use(limiter);

const sessions = new Map();

async function runModeration(text) {
  if (!process.env.LLM_MODERATION_URL || !process.env.LLM_API_KEY) return { ok: true };
  try {
    const resp = await axios.post(process.env.LLM_MODERATION_URL, {
      input: text
    }, {
      headers: { Authorization: `Bearer ${process.env.LLM_API_KEY}` }
    });
    const flagged = resp.data?.results?.[0]?.flagged || false;
    return { ok: !flagged, raw: resp.data };
  } catch (err) {
    console.warn('Moderation check failed, allowing by default', err?.message);
    return { ok: true, error: err.message };
  }
}

app.post('/api/chat', async (req, res) => {
  try {
    const { sessionId, message } = req.body;
    if (!message) return res.status(400).json({ error: 'Missing message' });

    const mod = await runModeration(message);
    if (!mod.ok) return res.status(400).json({ error: 'Message violates policy', details: mod.raw });

    const sid = sessionId || uuidv4();
    if (!sessions.has(sid)) sessions.set(sid, { messages: [] });

    const session = sessions.get(sid);
    session.messages.push({ role: 'user', content: message });

    const llmReqBody = {
      model: process.env.LLM_MODEL || 'gpt-4o-mini',
      messages: session.messages,
      max_tokens: 800,
      temperature: 0.7
    };

    const providerResp = await axios.post(
      process.env.LLM_API_URL || 'https://api.openai.com/v1/chat/completions',
      llmReqBody,
      {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.LLM_API_KEY}`
        },
        timeout: 120000
      }
    );

    const llmMessage = providerResp.data?.choices?.[0]?.message?.content
      ?? providerResp.data?.choices?.[0]?.text
      ?? JSON.stringify(providerResp.data);

    session.messages.push({ role: 'assistant', content: llmMessage });

    res.json({ sessionId: sid, reply: llmMessage });
  } catch (err) {
    console.error(err?.response?.data || err.message || err);
    res.status(500).json({ error: 'Server error', details: err?.response?.data ?? err.message });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Server running on port ${port}`));