import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { BadRequestException } from '@nestjs/common';
import { AudioQuality } from '@my-spotify/shared-types';
import {
  HlsTranscoderService,
  rewritePlaylistSegmentUrls,
} from './hls-transcoder.service.js';

const execFileAsync = promisify(execFile);

describe('HlsTranscoderService', () => {
  it('rewrites segment paths and preserves query token when present', () => {
    const raw = [
      '#EXTM3U',
      '#EXT-X-VERSION:3',
      '#EXTINF:6.000000,',
      'seg_0000.ts',
      '#EXTINF:4.200000,',
      'seg_0001.ts',
      '#EXT-X-ENDLIST',
    ].join('\n');

    const withoutToken = rewritePlaylistSegmentUrls(raw);
    expect(withoutToken).toContain('segments/seg_0000.ts');
    expect(withoutToken).toContain('segments/seg_0001.ts');
    expect(withoutToken).not.toContain('?token=');

    const withToken = rewritePlaylistSegmentUrls(raw, 'abc.def.ghi');
    expect(withToken).toContain('segments/seg_0000.ts?token=abc.def.ghi');
    expect(withToken).toContain('segments/seg_0001.ts?token=abc.def.ghi');
  });

  it('transcodes audio via ffmpeg into cached HLS playlist + TS segments and rejects path traversal', async () => {
    const tempDir = await fs.mkdtemp(
      path.join(os.tmpdir(), 'my-spotify-hls-spec-'),
    );
    const cacheDir = path.join(tempDir, 'cache');
    const audioPath = path.join(tempDir, 'sample.mp3');

    const previousCacheDir = process.env.HLS_CACHE_DIR;
    process.env.HLS_CACHE_DIR = cacheDir;

    try {
      const service = new HlsTranscoderService();
      const hasFfmpeg = await service.isFfmpegAvailable();
      if (!hasFfmpeg) {
        return;
      }

      await execFileAsync('ffmpeg', [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440:duration=2',
        '-c:a',
        'libmp3lame',
        '-b:a',
        '192k',
        audioPath,
      ]);

      const stat = await fs.stat(audioPath);

      const playlist = await service.getPlaylistContent({
        trackId: 'spec-track-1',
        filePath: audioPath,
        fileMtimeMs: Math.floor(stat.mtimeMs),
        quality: AudioQuality.STANDARD,
        queryToken: 'tok123',
      });

      expect(playlist).toContain('#EXTM3U');
      expect(playlist).toContain('segments/seg_0000.ts?token=tok123');
      expect(playlist).toContain('#EXT-X-ENDLIST');

      const segment = await service.getSegmentPath({
        trackId: 'spec-track-1',
        filePath: audioPath,
        fileMtimeMs: Math.floor(stat.mtimeMs),
        quality: AudioQuality.STANDARD,
        segmentName: 'seg_0000.ts',
      });
      expect(segment.sizeBytes).toBeGreaterThan(0);

      await expect(
        service.getSegmentPath({
          trackId: 'spec-track-1',
          filePath: audioPath,
          fileMtimeMs: Math.floor(stat.mtimeMs),
          quality: AudioQuality.STANDARD,
          segmentName: '../etc/passwd',
        }),
      ).rejects.toThrow(BadRequestException);
    } finally {
      if (previousCacheDir === undefined) {
        delete process.env.HLS_CACHE_DIR;
      } else {
        process.env.HLS_CACHE_DIR = previousCacheDir;
      }
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });
});
