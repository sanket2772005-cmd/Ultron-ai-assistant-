import { z } from 'zod';

const schema = z.object({
  messages: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string().min(1).max(30000),
  })).min(1).max(80),
});

export async function chat(input: unknown): Promise<{ content: string }> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new Error('Invalid conversation payload.');

  const provider = process.env.AI_PROVIDER || 'openai';
  const key = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const base = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  if (!['openai', 'openai-compatible'].includes(provider)) throw new Error('Configured provider is not supported by this starter.');
  if (!key) throw new Error('AI provider is not configured. Add OPENAI_API_KEY to the server .env file and restart ULTRON.');

  let endpoint: URL;
  try { endpoint = new URL(base); } catch { throw new Error('The configured AI endpoint is not a valid URL.'); }
  if (endpoint.protocol !== 'https:' && !(endpoint.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(endpoint.hostname))) {
    throw new Error('Use HTTPS for remote AI endpoints. HTTP is allowed only for localhost.');
  }

  const response = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: 'You are ULTRON, a sophisticated, calm, confident and helpful personal AI assistant. Be clear, capable and conversational. Never claim to have performed actions outside this chat.' },
        ...parsed.data.messages,
      ],
      temperature: 0.7,
    }),
    signal: AbortSignal.timeout(90000),
  });
  const body: any = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.error?.message || `Provider request failed (${response.status}).`);
  const content = body?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) throw new Error('The AI provider returned an empty response.');
  return { content };
}
