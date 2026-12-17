# Mastra: ProviderHistoryCompat leaves an orphan reasoning-only turn after stripping a foreign hosted tool

`strip-foreign-provider-executed-tools` removes an OpenAI step's provider-executed `web_search` call and result
when the history is sent to Google, but keeps the step's OpenAI reasoning. That reasoning is encrypted with
empty text, so `@ai-sdk/google` drops it, and the step goes out as `{"role":"model","parts":[]}`. Vertex rejects
the request with `Unable to submit request because it must include at least one parts field`, so every Gemini
turn of a chat that used OpenAI's hosted web search fails.

No API keys needed: the Vertex request body is captured locally.

```sh
npm install
npm run repro   # exits 1 while the bug exists
```
