import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';

test('AI helper: returns the text, and turns every failure into a clear message', async () => {
  let reply, status = 200, last;
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => { raw += d; }).on('end', () => { last = JSON.parse(raw); res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(reply)); });
  }).listen(0);
  await new Promise((r) => server.once('listening', r));
  const before = { url: process.env.ANTHROPIC_BASE_URL, key: process.env.ANTHROPIC_API_KEY };
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${server.address().port}`;
  process.env.ANTHROPIC_API_KEY = 'test';
  try {
    const { claudeHelper } = await import('../src/ai.js');
    const write = claudeHelper();
    const message = (stop_reason, text) => ({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason, content: [{ type: 'thinking', thinking: '', signature: 's' }, ...(text ? [{ type: 'text', text }] : [])], usage: {} });
    reply = message('end_turn', ' A plan ');
    assert.equal(await write('plan', { skill: 'Python' }), 'A plan');
    assert.equal(last.model, 'claude-opus-5-6');
    assert.equal(last.fallbacks, 'default');
    reply = message('refusal');
    await assert.rejects(write('recap', {}), { status: 422 });
    reply = message('max_tokens', 'half');
    await assert.rejects(write('recap', {}), { status: 503 });
    status = 401; reply = { type: 'error', error: { type: 'authentication_error', message: 'no' } };
    await assert.rejects(write('recap', {}), { status: 503 });
    status = 200; reply = message('end_turn', 'ok');
    await claudeHelper({ model: 'claude-haiku-5-5' })('plan', {});
    assert.equal(last.fallbacks, undefined);
  } finally {
    for (const [name, value] of [['ANTHROPIC_BASE_URL', before.url], ['ANTHROPIC_API_KEY', before.key]]) { if (value === undefined) delete process.env[name]; else process.env[name] = value; }
    server.closeAllConnections(); server.close();
  }
});
