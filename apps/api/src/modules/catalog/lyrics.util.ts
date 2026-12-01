import fs from 'node:fs/promises';
import path from 'node:path';
import {
  LyricsFormat,
  type LyricsLineDto,
  type LyricsSource,
  type TrackLyricsDto,
} from '@my-spotify/shared-types';

const TIMESTAMP_TAG_REGEX = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const OFFSET_TAG_REGEX = /^\[offset:\s*([+-]?\d+)\s*\]$/i;
const METADATA_TAG_REGEX = /^\[[a-zA-Z]{2,12}:.*\]$/;

function parseTimestampSeconds(
  minutesStr: string,
  secondsStr: string,
  fractionStr?: string,
): number {
  const minutes = Number.parseInt(minutesStr, 10);
  const seconds = Number.parseInt(secondsStr, 10);

  let fractionalSeconds = 0;
  if (fractionStr) {
    if (fractionStr.length === 1) {
      fractionalSeconds = Number.parseInt(fractionStr, 10) / 10;
    } else if (fractionStr.length === 2) {
      fractionalSeconds = Number.parseInt(fractionStr, 10) / 100;
    } else {
      fractionalSeconds = Number.parseInt(fractionStr.slice(0, 3), 10) / 1000;
    }
  }

  return minutes * 60 + seconds + fractionalSeconds;
}

export function parseLrcContent(
  trackId: string,
  rawInput: string,
  source: LyricsSource,
): TrackLyricsDto | null {
  const rawText = rawInput.replace(/^\uFEFF/, '').trim();
  if (!rawText) {
    return null;
  }

  const rawLines = rawText.split(/\r?\n/);
  let offsetSeconds = 0;

  for (const line of rawLines) {
    const match = OFFSET_TAG_REGEX.exec(line.trim());
    if (match?.[1]) {
      const offsetMs = Number.parseInt(match[1], 10);
      if (Number.isFinite(offsetMs)) {
        // LRC spec: positive [offset:+500] shifts lyrics earlier (subtract from timestamp)
        offsetSeconds = offsetMs / 1000;
      }
    }
  }

  const syncedEntries: Array<{ timeSeconds: number; text: string; order: number }> = [];
  let orderCounter = 0;

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      continue;
    }

    const timestamps: number[] = [];
    TIMESTAMP_TAG_REGEX.lastIndex = 0;
    let match = TIMESTAMP_TAG_REGEX.exec(trimmed);
    while (match !== null) {
      if (match[1] !== undefined && match[2] !== undefined) {
        const baseSeconds = parseTimestampSeconds(match[1], match[2], match[3]);
        const adjusted = Math.max(
          0,
          Math.round((baseSeconds - offsetSeconds) * 1000) / 1000,
        );
        timestamps.push(adjusted);
      }
      match = TIMESTAMP_TAG_REGEX.exec(trimmed);
    }

    if (timestamps.length === 0) {
      continue;
    }

    const text = trimmed.replace(TIMESTAMP_TAG_REGEX, '').trim();
    for (const timeSeconds of timestamps) {
      syncedEntries.push({
        timeSeconds,
        text,
        order: orderCounter++,
      });
    }
  }

  if (syncedEntries.length > 0) {
    syncedEntries.sort((a, b) =>
      a.timeSeconds !== b.timeSeconds
        ? a.timeSeconds - b.timeSeconds
        : a.order - b.order,
    );

    const lines: LyricsLineDto[] = syncedEntries.map((entry) => ({
      timeSeconds: entry.timeSeconds,
      text: entry.text,
    }));

    return {
      trackId,
      format: LyricsFormat.LRC,
      synced: true,
      source,
      lines,
      rawText,
    };
  }

  const plainLines: LyricsLineDto[] = rawLines
    .map((line) => line.trim())
    .filter((line) => !METADATA_TAG_REGEX.test(line))
    .map((text) => ({
      timeSeconds: null,
      text,
    }));

  const hasNonEmptyLine = plainLines.some((line) => line.text.length > 0);
  if (!hasNonEmptyLine) {
    return null;
  }

  return {
    trackId,
    format: LyricsFormat.PLAIN,
    synced: false,
    source,
    lines: plainLines,
    rawText,
  };
}

export async function findSidecarLrcFile(
  audioFilePath: string,
): Promise<string | null> {
  const parsed = path.parse(audioFilePath);
  const candidates = [
    path.join(parsed.dir, `${parsed.name}.lrc`),
    path.join(parsed.dir, `${parsed.name}.LRC`),
  ];

  for (const candidate of candidates) {
    try {
      const stat = await fs.stat(candidate);
      if (stat.isFile()) {
        return candidate;
      }
    } catch {
      // continue checking next candidate
    }
  }

  return null;
}
