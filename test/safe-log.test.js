import test from 'node:test';
import assert from 'node:assert/strict';
import { logServerError } from '../api/safe-log.js';

test('server logs omit exception messages that may contain credentials', () => {
  const previous = console.error;
  const calls = [];
  console.error = (...values) => calls.push(values);
  try {
    logServerError('Database failed', Object.assign(new Error('postgresql://user:secret@example.com/db'), { code: '22P02' }));
  } finally {
    console.error = previous;
  }
  assert.equal(calls[0][0], 'Database failed');
  assert.equal(calls[0][1].code, '22P02');
  assert.doesNotMatch(JSON.stringify(calls), /secret|postgresql/);
});
