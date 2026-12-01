import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { llmProvider, llmStatus, normalizeLlmResult, parseMenuWithLLM } from './llm-parser.js';

const WEEK = '2026-12-07';
const ENV_KEYS = ['MENU_LLM', 'MENU_LLM_PROVIDER', 'ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'OLLAMA_MODEL'];
const savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
afterEach(() => {
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
});

const MODEL_OUTPUT = {
  days: [
    { date: '2026-12-07', mains: ['Pierogi ruskie', ' Pierogi  ruskie ', 'Kotlet schabowy'], soups: ['Żurek'] },
    { date: '2026-12-08', mains: ['Gulasz'], soups: [] },
    { date: '2026-12-14', mains: ['Spoza tygodnia'], soups: [] },
  ],
  warnings: ['Brak menu na piątek.'],
};

function assertNormalized(r) {
  assert.equal(r.days.length, 5);
  assert.deepEqual(r.days[0], { date: '2026-12-07', mains: ['Pierogi ruskie', 'Kotlet schabowy'], soups: ['Żurek'] });
  assert.deepEqual(r.days[1].mains, ['Gulasz']);
  assert.deepEqual(r.days[4], { date: '2026-12-11', mains: [], soups: [] });
  assert.ok(r.warnings.includes('Brak menu na piątek.'));
  assert.ok(r.warnings.some((w) => w.includes('2026-12-14')));
}

/* ───────────── wybór trybu ───────────── */

test('bez klucza domyślnie Ollama, z kluczem Claude, MENU_LLM_PROVIDER wymusza', () => {
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_AUTH_TOKEN;
  delete process.env.MENU_LLM_PROVIDER;
  assert.equal(llmProvider(), 'ollama');
  process.env.ANTHROPIC_API_KEY = 'sk-test';
  assert.equal(llmProvider(), 'anthropic');
  process.env.MENU_LLM_PROVIDER = 'ollama';
  assert.equal(llmProvider(), 'ollama');
});

/* ───────────── Ollama ───────────── */

/** Atrapa fetch: zapamiętuje zapytania i zwraca zadaną odpowiedź (albo rzuca błąd). */
function fakeFetch(handler) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url, init, body: init?.body ? JSON.parse(init.body) : undefined });
    return handler(url, init);
  };
  impl.calls = calls;
  return impl;
}
const jsonResponse = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

test('Ollama: wysyła schemat JSON i porządkuje odpowiedź', async () => {
  process.env.MENU_LLM_PROVIDER = 'ollama';
  const fetchImpl = fakeFetch(() => jsonResponse(200, { done_reason: 'stop', message: { content: JSON.stringify(MODEL_OUTPUT) } }));
  const r = await parseMenuWithLLM('PONIEDZIAŁEK\nPierogi ruskie', WEEK, { fetchImpl });

  const { url, body } = fetchImpl.calls[0];
  assert.match(url, /\/api\/chat$/);
  assert.equal(body.model, 'qwen2.5:3b');
  assert.equal(body.stream, false);
  assert.equal(body.format.type, 'object');
  assert.ok(body.format.properties.days, 'schemat zawiera days');
  assert.equal(body.messages[0].role, 'system');
  assert.match(body.messages[1].content, /piątek: 2026-12-11/);
  assertNormalized(r);
});

test('Ollama: czytelne błędy (brak Ollamy, brak modelu, zły JSON, timeout)', async () => {
  process.env.MENU_LLM_PROVIDER = 'ollama';
  const refused = fakeFetch(() => { throw new TypeError('fetch failed'); });
  await assert.rejects(parseMenuWithLLM('x', WEEK, { fetchImpl: refused }), (e) => e.status === 503 && /Ollama nie działa/.test(e.message));

  const noModel = fakeFetch(() => jsonResponse(404, { error: 'model not found' }));
  await assert.rejects(parseMenuWithLLM('x', WEEK, { fetchImpl: noModel }), (e) => e.status === 503 && /ollama pull qwen2.5:3b/.test(e.message));

  const badJson = fakeFetch(() => jsonResponse(200, { message: { content: 'to nie jest json' } }));
  await assert.rejects(parseMenuWithLLM('x', WEEK, { fetchImpl: badJson }), (e) => e.status === 502);

  const wrongShape = fakeFetch(() => jsonResponse(200, { message: { content: '{"dni": []}' } }));
  await assert.rejects(parseMenuWithLLM('x', WEEK, { fetchImpl: wrongShape }), (e) => e.status === 502 && /złym formacie/.test(e.message));

  const timeout = fakeFetch(() => { throw new DOMException('timeout', 'TimeoutError'); });
  await assert.rejects(parseMenuWithLLM('x', WEEK, { fetchImpl: timeout }), (e) => e.status === 504);
});

test('Ollama: status pokazuje, czy model jest pobrany', async () => {
  process.env.MENU_LLM_PROVIDER = 'ollama';
  const withModel = fakeFetch(() => jsonResponse(200, { models: [{ name: 'qwen2.5:3b', model: 'qwen2.5:3b' }] }));
  assert.equal((await llmStatus({ fetchImpl: withModel })).ready, true);

  const without = fakeFetch(() => jsonResponse(200, { models: [] }));
  const s = await llmStatus({ fetchImpl: without });
  assert.equal(s.ready, false);
  assert.match(s.hint, /ollama pull/);

  const down = fakeFetch(() => { throw new TypeError('fetch failed'); });
  assert.match((await llmStatus({ fetchImpl: down })).hint, /Ollama nie działa/);
});

/* ───────────── Claude ───────────── */

/** Atrapa klienta Anthropic: zapamiętuje zapytanie i zwraca zadaną odpowiedź. */
function fakeClient(response) {
  const calls = [];
  return {
    calls,
    beta: { messages: { parse: async (params) => { calls.push(params); return response; } } },
  };
}

test('Claude: wysyła poprawne zapytanie i porządkuje odpowiedź', async () => {
  process.env.MENU_LLM_PROVIDER = 'anthropic';
  const client = fakeClient({ stop_reason: 'end_turn', parsed_output: MODEL_OUTPUT });
  const r = await parseMenuWithLLM('PONIEDZIAŁEK\nPierogi ruskie', WEEK, { client });

  const params = client.calls[0];
  assert.equal(params.model, 'claude-opus-5-5');
  assert.equal(params.fallbacks, 'default');
  assert.deepEqual(params.betas, ['server-side-fallback-2026-07-01']);
  assert.ok(params.output_config.format, 'structured outputs');
  assert.match(params.messages[0].content, /<mail>\nPONIEDZIAŁEK\nPierogi ruskie\n<\/mail>/);
  assertNormalized(r);
});

test('Claude: odmowa modelu i ucięta odpowiedź dają czytelny błąd', async () => {
  process.env.MENU_LLM_PROVIDER = 'anthropic';
  await assert.rejects(
    parseMenuWithLLM('x', WEEK, { client: fakeClient({ stop_reason: 'refusal', parsed_output: null }) }),
    (e) => e.status === 502 && /odmówił/.test(e.message),
  );
  await assert.rejects(
    parseMenuWithLLM('x', WEEK, { client: fakeClient({ stop_reason: 'max_tokens', parsed_output: null }) }),
    (e) => e.status === 502 && /ucięta/.test(e.message),
  );
});

/* ───────────── wspólne ───────────── */

test('MENU_LLM=off wyłącza AI', async () => {
  process.env.MENU_LLM = 'off';
  await assert.rejects(parseMenuWithLLM('x', WEEK, { client: fakeClient({}), fetchImpl: fakeFetch(() => {}) }), (e) => e.status === 503);
});

test('normalizacja odporna na brakujące pola', () => {
  const r = normalizeLlmResult({ days: [{ date: '2026-12-09' }] }, WEEK);
  assert.deepEqual(r.days[2], { date: '2026-12-09', mains: [], soups: [] });
  assert.deepEqual(r.warnings, []);
});
