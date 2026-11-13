import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeReceipt, receiptAnalysisConfigured } from './receipt-analysis.js';
test('vision extraction is opt-in, validates suggestions, and never invents uncertain dates', async () => {
  const keys = ['RECEIPT_AI_ENABLED', 'RECEIPT_AI_URL', 'RECEIPT_AI_KEY', 'RECEIPT_AI_MODEL'];
  const original = Object.fromEntries(keys.map((key) => [key, process.env[key]])); const originalFetch = globalThis.fetch;
  try {
    for (const key of keys) delete process.env[key];
    assert.equal(receiptAnalysisConfigured(), false);
    await assert.rejects(analyzeReceipt('https://private-image.invalid/file'), /not configured/);
    process.env.RECEIPT_AI_ENABLED = 'true'; process.env.RECEIPT_AI_URL = 'https://vision.invalid/v1/chat/completions'; process.env.RECEIPT_AI_KEY = 'test-only'; process.env.RECEIPT_AI_MODEL = 'configured-model';
    let fields: Record<string, unknown> = { amountCents: 1525, transactionDate: '2024-02-29', currency: 'CAD' };
    globalThis.fetch = async (_input, init) => { const payload = JSON.parse(String(init?.body)); assert.equal(payload.model, 'configured-model'); assert.equal(payload.messages[1].content[1].image_url.url, 'https://private-image.invalid/file'); return Response.json({ choices: [{ message: { content: JSON.stringify(fields) } }] }); };
    assert.deepEqual(await analyzeReceipt('https://private-image.invalid/file'), fields);
    fields = { amountCents: -10, transactionDate: '2025-02-29', currency: 'unknown' };
    assert.deepEqual(await analyzeReceipt('https://private-image.invalid/file'), { amountCents: null, transactionDate: null, currency: null });
  } finally {
    globalThis.fetch = originalFetch;
    for (const key of keys) if (original[key] === undefined) delete process.env[key]; else process.env[key] = original[key];
  }
});
