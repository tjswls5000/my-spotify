import type { LyricsFormat } from './enums.js';

export type LyricsSource = 'lrc_file' | 'embedded';

export interface LyricsLineDto {
  timeSeconds: number | null;
  text: string;
}

export interface TrackLyricsDto {
  trackId: string;
  format: LyricsFormat;
  synced: boolean;
  source: LyricsSource;
  lines: LyricsLineDto[];
  rawText: string;
}
