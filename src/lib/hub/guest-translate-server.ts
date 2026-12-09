import Anthropic from '@anthropic-ai/sdk'
import type { Complete } from './guest-translate'

const MODEL = 'claude-haiku-4-5'

/** Заявка към Claude Haiku; ключът е същият като за чата. Хвърля при липсващ ключ или грешка. */
export const completeWithHaiku: Complete = async (system, user) => {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error('Липсва ключ за превода')
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  const res = await client.messages.create({ model: MODEL, max_tokens: 4000, system, messages: [{ role: 'user', content: user }] })
  return res.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map(b => b.text).join('')
}
