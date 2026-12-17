// Minimal repro: an OpenAI step with encrypted (empty-text) reasoning and a provider-executed web_search,
// replayed to a Google Vertex model. ProviderHistoryCompat strips the foreign provider-executed call but keeps
// the reasoning; @ai-sdk/google drops empty unsigned reasoning, so a model content with no parts is sent and
// Vertex answers 400 "must include at least one parts field". No API keys: the request body is captured locally.
import { createVertex } from '@ai-sdk/google-vertex';
import { MessageList } from '@mastra/core/agent/message-list';
import { ProviderHistoryCompat } from '@mastra/core/processors';

const at = (n) => new Date(Date.UTC(2026, 11, 16, 0, 0, n));
const message = (id, n, role, parts) => ({ id, role, createdAt: at(n), threadId: 't', resourceId: 'r', content: { format: 2, parts } });
const reasoning = (id) => ({ type: 'reasoning', reasoning: '', details: [{ type: 'text', text: '' }], providerMetadata: { openai: { itemId: id, reasoningEncryptedContent: 'enc' } } });

// An assistant turn as Mastra stores an OpenAI Responses run: step 1 reasons and runs the hosted web_search,
// step 2 reasons and answers.
const list = new MessageList({ threadId: 't', resourceId: 'r' });
list.add([
  message('m1', 1, 'user', [{ type: 'text', text: 'what is new?' }]),
  message('m2', 2, 'assistant', [
    { type: 'step-start' }, reasoning('rs_1'),
    { type: 'tool-invocation', providerExecuted: true, providerMetadata: { openai: { itemId: 'ws_1' } },
      toolInvocation: { state: 'result', toolCallId: 'ws_1', toolName: 'web_search', args: {}, result: { status: 'completed' } } },
    { type: 'step-start' }, reasoning('rs_2'), { type: 'text', text: 'Here it is.', providerMetadata: { openai: { itemId: 'msg_1' } } },
  ]),
  message('m3', 3, 'user', [{ type: 'text', text: 'and now on Gemini?' }]),
], 'memory');

let body;
const fetch = async (_url, init) => { body = JSON.parse(String(init.body)); throw new Error('captured'); };
const model = createVertex({ apiKey: 'test', fetch })('gemini-3-flash');
const prompt = await list.get.all.aiV5.llmPrompt();
const result = new ProviderHistoryCompat().processLLMRequest({ prompt, model });
await Promise.resolve(model.doStream({ prompt: result?.prompt ?? prompt })).catch(() => {});

console.log('prompt after ProviderHistoryCompat:', JSON.stringify((result?.prompt ?? prompt).map((m) => ({ role: m.role, content: m.content.map((p) => p.type) }))));
console.log('Vertex contents:', JSON.stringify(body.contents));
const empty = body.contents.filter((c) => c.parts.length === 0);
if (empty.length) {
  console.error(`BUG: ${empty.length} content(s) with no parts; Vertex rejects this request with "must include at least one parts field".`);
  process.exit(1);
}
console.log('OK: every content has parts.');
