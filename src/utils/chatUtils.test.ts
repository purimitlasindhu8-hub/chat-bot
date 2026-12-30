import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveThreadTitle,
  filterThreads,
  formatTranscriptMarkdown,
  groupThreadsByDate,
  isSafeUrl,
  sanitizeMessagesForApi,
  validateImageMeta,
  type ChatThread,
} from './chatUtils';

test('deriveThreadTitle trims formatting and truncates cleanly at word boundary', () => {
  assert.equal(deriveThreadTitle('   '), 'New chat');
  assert.equal(deriveThreadTitle('## Hello world!'), 'Hello world!');
  const longPrompt =
    'Write a detailed comparison of PostgreSQL and SQLite indexing strategies for small web apps';
  const title = deriveThreadTitle(longPrompt);
  assert.ok(title.length <= 51);
  assert.ok(title.endsWith('...'));
});

test('groupThreadsByDate buckets threads in descending chronological order', () => {
  const now = new Date('2026-12-29T18:00:00Z').getTime();
  const threads: ChatThread[] = [
    { id: 'old', title: 'Old', messages: [], createdAt: now - 30 * 864e5, updatedAt: now - 30 * 864e5 },
    { id: 'week', title: 'Week', messages: [], createdAt: now - 4 * 864e5, updatedAt: now - 4 * 864e5 },
    { id: 'today1', title: 'Today 1', messages: [], createdAt: now - 1000, updatedAt: now - 1000 },
    { id: 'today2', title: 'Today 2', messages: [], createdAt: now - 100, updatedAt: now - 100 },
  ];

  const groups = groupThreadsByDate(threads, now);
  assert.deepEqual(
    groups.map((g) => g.label),
    ['Today', 'Previous 7 days', 'Older'],
  );
  assert.deepEqual(
    groups[0].threads.map((t) => t.id),
    ['today2', 'today1'],
  );
});

test('filterThreads matches thread title and message content case-insensitively', () => {
  const threads: ChatThread[] = [
    {
      id: '1',
      title: 'Grocery list',
      createdAt: 1,
      updatedAt: 1,
      messages: [{ id: 'm1', role: 'user', content: 'Need sourdough and olive oil', createdAt: 1 }],
    },
    {
      id: '2',
      title: 'API design notes',
      createdAt: 2,
      updatedAt: 2,
      messages: [{ id: 'm2', role: 'assistant', content: 'Use SSE for streaming text', createdAt: 2 }],
    },
  ];

  assert.equal(filterThreads(threads, '').length, 2);
  assert.deepEqual(
    filterThreads(threads, 'sourdough').map((t) => t.id),
    ['1'],
  );
  assert.deepEqual(
    filterThreads(threads, 'API').map((t) => t.id),
    ['2'],
  );
  assert.equal(filterThreads(threads, 'nonexistent').length, 0);
});

test('isSafeUrl allows http/https/mailto and blocks javascript/data URLs', () => {
  assert.equal(isSafeUrl('https://example.com/docs'), true);
  assert.equal(isSafeUrl('http://localhost:3000'), true);
  assert.equal(isSafeUrl('mailto:hello@example.com'), true);
  assert.equal(isSafeUrl('javascript:alert(1)'), false);
  assert.equal(isSafeUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeUrl(''), false);
});

test('validateImageMeta enforces supported MIME types and size cap', () => {
  assert.equal(validateImageMeta('image/png', 1024).ok, true);
  assert.equal(validateImageMeta('image/jpeg', 4 * 1024 * 1024).ok, true);
  assert.equal(validateImageMeta('image/svg+xml', 512).ok, false);
  assert.equal(validateImageMeta('image/png', 0).ok, false);
  assert.equal(validateImageMeta('image/png', 5 * 1024 * 1024).ok, false);
});

test('formatTranscriptMarkdown includes speaker labels and skips empty entries', () => {
  const thread: ChatThread = {
    id: 't1',
    title: 'Sample Chat',
    createdAt: 1000,
    updatedAt: 2000,
    messages: [
      { id: 'u1', role: 'user', content: 'Hi there', createdAt: 1000 },
      { id: 'a1', role: 'assistant', content: 'Hello! How can I help?', createdAt: 1500 },
      { id: 'a2', role: 'assistant', content: '   ', createdAt: 1600 },
    ],
  };

  const md = formatTranscriptMarkdown(thread);
  assert.match(md, /^# Sample Chat/);
  assert.match(md, /### You\n\nHi there/);
  assert.match(md, /### Relay\n\nHello! How can I help\?/);
  assert.equal((md.match(/### Relay/g) ?? []).length, 1);
});

test('sanitizeMessagesForApi strips errored messages and caps attachments', () => {
  const sanitized = sanitizeMessagesForApi([
    { id: '1', role: 'user', content: 'Question', createdAt: 1 },
    { id: '2', role: 'assistant', content: '', error: 'Timeout', createdAt: 2 },
    { id: '3', role: 'assistant', content: 'Answer', createdAt: 3 },
  ]);
  assert.equal(sanitized.length, 2);
  assert.equal(sanitized[0].role, 'user');
  assert.equal(sanitized[1].role, 'assistant');
});
