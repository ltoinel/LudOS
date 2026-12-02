import { describe, expect, it } from 'vitest';
import { faqFromMarkdown, manForPage, shortDesc } from '../src/lib/content.ts';

describe('shortDesc', () => {
  it('drops the examples from a command description', () => {
    expect(shortDesc('generate a password — e.g. password 24')).toBe('generate a password');
    expect(shortDesc('who am I')).toBe('who am I');
  });
});

describe('manForPage', () => {
  it('turns the NAME line into the page heading and drops the NAME section', () => {
    const man = '# QR(1)\n\n## NAME\nqr — render text as a QR code\n\n## SYNOPSIS\nqr <text>';
    const page = manForPage(man);
    expect(page.split('\n')[0]).toBe('# qr — render text as a QR code');
    expect(page).not.toContain('## NAME');
    expect(page).toContain('## SYNOPSIS\nqr <text>');
  });
  it('joins a NAME line that wraps', () => {
    const man = '# M(1)\n\n## NAME\nm — a long line that\n  wraps here\n\n## DESCRIPTION\nx';
    expect(manForPage(man).split('\n')[0]).toBe('# m — a long line that wraps here');
  });
  it('leaves a man page without NAME untouched', () => {
    expect(manForPage('# X(1)\n\nbody')).toBe('# X(1)\n\nbody');
  });
});

describe('faqFromMarkdown', () => {
  it('pairs each question heading with its plain-text answer', () => {
    const md =
      '# FAQ\n\nIntro.\n\n## Who?\n\nA **bold** [link](https://x.y) answer\nover two lines.\n\n' +
      '### Where?\n\n- here\n- there\n\n## Not a question\n\nIgnored.';
    expect(faqFromMarkdown(md)).toEqual([
      { question: 'Who?', answer: 'A bold link answer over two lines.' },
      { question: 'Where?', answer: 'here there' },
    ]);
  });

  it('needs at least two questions to be a FAQ', () => {
    expect(faqFromMarkdown('# About\n\n## Why?\n\nBecause.')).toEqual([]);
    expect(faqFromMarkdown('# About\n\nJust text.')).toEqual([]);
  });
});
