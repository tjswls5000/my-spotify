import { LyricsFormat } from '@my-spotify/shared-types';
import { parseLrcContent } from './lyrics.util.js';

describe('parseLrcContent', () => {
  it('parses synced LRC timestamps, multi-timestamps, and sorts chronologically', () => {
    const lrc = [
      '[ti:Midnight Rain]',
      '[ar:Test Artist]',
      '[00:12.50][01:02.25]Chorus line repeated',
      '[00:05.00]Opening verse',
      '[00:25.125]Millisecond precision line',
    ].join('\n');

    const result = parseLrcContent('track-1', lrc, 'lrc_file');
    expect(result).not.toBeNull();
    expect(result?.format).toBe(LyricsFormat.LRC);
    expect(result?.synced).toBe(true);
    expect(result?.source).toBe('lrc_file');
    expect(result?.lines).toEqual([
      { timeSeconds: 5, text: 'Opening verse' },
      { timeSeconds: 12.5, text: 'Chorus line repeated' },
      { timeSeconds: 25.125, text: 'Millisecond precision line' },
      { timeSeconds: 62.25, text: 'Chorus line repeated' },
    ]);
  });

  it('applies LRC [offset:] tags accurately and clamps to >= 0', () => {
    const lrc = [
      '[offset:+500]',
      '[00:00.20]Very early line',
      '[00:10.50]Shifted earlier by 0.5s',
    ].join('\n');

    const result = parseLrcContent('track-2', lrc, 'lrc_file');
    expect(result?.lines).toEqual([
      { timeSeconds: 0, text: 'Very early line' },
      { timeSeconds: 10, text: 'Shifted earlier by 0.5s' },
    ]);
  });

  it('falls back to PLAIN format when no timestamps exist', () => {
    const plain = 'First line\nSecond line\nThird line';
    const result = parseLrcContent('track-3', plain, 'embedded');

    expect(result).not.toBeNull();
    expect(result?.format).toBe(LyricsFormat.PLAIN);
    expect(result?.synced).toBe(false);
    expect(result?.source).toBe('embedded');
    expect(result?.lines).toEqual([
      { timeSeconds: null, text: 'First line' },
      { timeSeconds: null, text: 'Second line' },
      { timeSeconds: null, text: 'Third line' },
    ]);
  });

  it('returns null for empty or metadata-only content', () => {
    expect(parseLrcContent('track-4', '   \n\t  ', 'lrc_file')).toBeNull();
    expect(
      parseLrcContent('track-4', '[ti:Title Only]\n[ar:Artist]', 'lrc_file'),
    ).toBeNull();
  });
});
