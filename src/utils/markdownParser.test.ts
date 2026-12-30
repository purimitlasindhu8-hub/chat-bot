import test from 'node:test';
import assert from 'node:assert/strict';
import { parseInline, parseMarkdown } from './markdownParser';

test('parseMarkdown handles headings, paragraphs, lists, and fenced code blocks', () => {
  const input = [
    '## Overview',
    '',
    'Here is a **bold** note and `inline()`.',
    '',
    '- First item',
    '- Second item',
    '',
    '```ts',
    'const x = 1;',
    '```',
  ].join('\n');

  const blocks = parseMarkdown(input);
  assert.equal(blocks.length, 4);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[1].type, 'paragraph');
  assert.equal(blocks[2].type, 'ul');
  assert.equal(blocks[3].type, 'codeblock');
  if (blocks[3].type === 'codeblock') {
    assert.equal(blocks[3].language, 'ts');
    assert.equal(blocks[3].code, 'const x = 1;');
  }
});

test('parseMarkdown handles unclosed fenced code blocks gracefully during streaming', () => {
  const blocks = parseMarkdown('```python\nprint("hi")');
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].type, 'codeblock');
  if (blocks[0].type === 'codeblock') {
    assert.equal(blocks[0].language, 'python');
    assert.equal(blocks[0].code, 'print("hi")');
  }
});

test('parseMarkdown handles tables and blockquotes', () => {
  const input = [
    '| Tool | Speed |',
    '| --- | --- |',
    '| Quick | Fast |',
    '| Deep | Thorough |',
    '',
    '> Keep it simple.',
  ].join('\n');

  const blocks = parseMarkdown(input);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].type, 'table');
  if (blocks[0].type === 'table') {
    assert.equal(blocks[0].headers.length, 2);
    assert.equal(blocks[0].rows.length, 2);
  }
  assert.equal(blocks[1].type, 'blockquote');
});

test('parseInline allows safe links and rejects unsafe javascript links', () => {
  const safe = parseInline('[Docs](https://example.com)');
  assert.equal(safe.length, 1);
  assert.equal(safe[0].type, 'link');

  const unsafe = parseInline('[Click](javascript:alert(1))');
  assert.equal(unsafe.length, 1);
  assert.equal(unsafe[0].type, 'text');
});

test('parseInline preserves snake_case words without italicizing them', () => {
  const tokens = parseInline('Use my_variable_name here');
  assert.equal(tokens.length, 1);
  assert.equal(tokens[0].type, 'text');
  if (tokens[0].type === 'text') {
    assert.equal(tokens[0].value, 'Use my_variable_name here');
  }
});

test('parseMarkdown trims leading indentation on paragraph lines', () => {
  const blocks = parseMarkdown('   Indented first line\n   Indented second line');
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].type, 'paragraph');
  if (blocks[0].type === 'paragraph' && blocks[0].children[0].type === 'text') {
    assert.equal(blocks[0].children[0].value, 'Indented first line\nIndented second line');
  }
});
