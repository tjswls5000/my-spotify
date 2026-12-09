import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  type OnModuleInit,
} from '@nestjs/common';
import { AudioQuality } from '@my-spotify/shared-types';

export type HlsTranscodeQuality = AudioQuality.HIGH | AudioQuality.STANDARD;

export interface HlsProfileConfig {
  quality: HlsTranscodeQuality;
  bitrateKbps: number;
  sampleRateHz: number;
  segmentDurationSeconds: number;
}

const HLS_PROFILES: Record<HlsTranscodeQuality, HlsProfileConfig> = {
  [AudioQuality.HIGH]: {
    quality: AudioQuality.HIGH,
    bitrateKbps: 320,
    sampleRateHz: 48_000,
    segmentDurationSeconds: 6,
  },
  [AudioQuality.STANDARD]: {
    quality: AudioQuality.STANDARD,
    bitrateKbps: 192,
    sampleRateHz: 44_100,
    segmentDurationSeconds: 6,
  },
};

const VALID_SEGMENT_NAME = /^seg_\d{4}\.ts$/;

export function isHlsTranscodeQuality(
  value: string,
): value is HlsTranscodeQuality {
  return value === AudioQuality.HIGH || value === AudioQuality.STANDARD;
}

export function getHlsProfile(quality: HlsTranscodeQuality): HlsProfileConfig {
  return HLS_PROFILES[quality];
}

export function rewritePlaylistSegmentUrls(
  playlistContent: string,
  queryToken?: string,
): string {
  const tokenSuffix =
    queryToken && queryToken.trim().length > 0
      ? `?token=${encodeURIComponent(queryToken.trim())}`
      : '';

  return playlistContent
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) {
        return line;
      }
      const segmentName = path.basename(trimmed);
      if (!VALID_SEGMENT_NAME.test(segmentName)) {
        return line;
      }
      return `segments/${segmentName}${tokenSuffix}`;
    })
    .join('\n');
}

@Injectable()
export class HlsTranscoderService implements OnModuleInit {
  private readonly logger = new Logger(HlsTranscoderService.name);
  private readonly inFlightJobs = new Map<string, Promise<string>>();
  private ffmpegAvailable: boolean | null = null;
  private readonly ffmpegPath: string;
  private readonly cacheRootDir: string;
  private readonly maxCacheEntries: number;

  constructor() {
    this.ffmpegPath = process.env.FFMPEG_PATH?.trim() || 'ffmpeg';
    this.cacheRootDir =
      process.env.HLS_CACHE_DIR?.trim() ||
      path.join(os.tmpdir(), 'my-spotify-hls-cache');
    const parsedMax = Number.parseInt(
      process.env.HLS_CACHE_MAX_ENTRIES ?? '50',
      10,
    );
    this.maxCacheEntries =
      Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : 50;
  }

  async onModuleInit(): Promise<void> {
    const available = await this.isFfmpegAvailable();
    if (available) {
      this.logger.log(
        `HLS transcoder ready (ffmpeg: ${this.ffmpegPath}, cache: ${this.cacheRootDir})`,
      );
    } else {
      this.logger.warn(
        `ffmpeg not found at "${this.ffmpegPath}". Falling back to direct progressive streaming.`,
      );
    }
  }

  async isFfmpegAvailable(): Promise<boolean> {
    if (this.ffmpegAvailable !== null) {
      return this.ffmpegAvailable;
    }

    const available = await new Promise<boolean>((resolve) => {
      const proc = spawn(this.ffmpegPath, ['-version'], {
        stdio: 'ignore',
      });
      proc.on('error', () => resolve(false));
      proc.on('close', (code) => resolve(code === 0));
    });

    this.ffmpegAvailable = available;
    return available;
  }

  private buildCacheKey(
    trackId: string,
    fileMtimeMs: number,
    quality: HlsTranscodeQuality,
  ): string {
    const safeTrackId = trackId.replace(/[^a-zA-Z0-9_-]/g, '_');
    return `${safeTrackId}-${Math.floor(fileMtimeMs)}-${quality}`;
  }

  async ensureHlsVariant(options: {
    trackId: string;
    filePath: string;
    fileMtimeMs: number;
    quality: HlsTranscodeQuality;
  }): Promise<string> {
    const available = await this.isFfmpegAvailable();
    if (!available) {
      throw new ServiceUnavailableException(
        'ffmpeg is not installed on the streaming server; HLS transcoding is unavailable.',
      );
    }

    const cacheKey = this.buildCacheKey(
      options.trackId,
      options.fileMtimeMs,
      options.quality,
    );
    const variantDir = path.join(this.cacheRootDir, cacheKey);
    const playlistPath = path.join(variantDir, 'index.m3u8');

    try {
      const stat = await fs.stat(playlistPath);
      if (stat.isFile() && stat.size > 0) {
        await fs.utimes(variantDir, new Date(), new Date()).catch(() => {});
        return variantDir;
      }
    } catch {
      // cache miss — transcode below
    }

    const existingJob = this.inFlightJobs.get(cacheKey);
    if (existingJob) {
      return existingJob;
    }

    const job = this.runFfmpegTranscode({
      filePath: options.filePath,
      quality: options.quality,
      variantDir,
      playlistPath,
    }).finally(() => {
      this.inFlightJobs.delete(cacheKey);
    });

    this.inFlightJobs.set(cacheKey, job);
    return job;
  }

  async getPlaylistContent(options: {
    trackId: string;
    filePath: string;
    fileMtimeMs: number;
    quality: HlsTranscodeQuality;
    queryToken?: string;
  }): Promise<string> {
    const variantDir = await this.ensureHlsVariant(options);
    const rawPlaylist = await fs.readFile(
      path.join(variantDir, 'index.m3u8'),
      'utf8',
    );
    return rewritePlaylistSegmentUrls(rawPlaylist, options.queryToken);
  }

  async getSegmentPath(options: {
    trackId: string;
    filePath: string;
    fileMtimeMs: number;
    quality: HlsTranscodeQuality;
    segmentName: string;
  }): Promise<{ filePath: string; sizeBytes: number }> {
    if (!VALID_SEGMENT_NAME.test(options.segmentName)) {
      throw new BadRequestException('Invalid HLS segment name');
    }

    const variantDir = await this.ensureHlsVariant(options);
    const resolvedDir = path.resolve(variantDir);
    const segmentPath = path.resolve(variantDir, options.segmentName);

    if (!segmentPath.startsWith(`${resolvedDir}${path.sep}`)) {
      throw new BadRequestException('Invalid HLS segment path');
    }

    try {
      const stat = await fs.stat(segmentPath);
      if (!stat.isFile()) {
        throw new NotFoundException('HLS segment not found');
      }
      return { filePath: segmentPath, sizeBytes: stat.size };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new NotFoundException(
        `HLS segment not found: ${options.segmentName}`,
      );
    }
  }

  private async runFfmpegTranscode(options: {
    filePath: string;
    quality: HlsTranscodeQuality;
    variantDir: string;
    playlistPath: string;
  }): Promise<string> {
    const profile = getHlsProfile(options.quality);
    await fs.mkdir(this.cacheRootDir, { recursive: true });

    const tempDir = `${options.variantDir}.tmp-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;
    await fs.mkdir(tempDir, { recursive: true });

    const tempPlaylistPath = path.join(tempDir, 'index.m3u8');
    const segmentPattern = path.join(tempDir, 'seg_%04d.ts');

    const args = [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-i',
      options.filePath,
      '-vn',
      '-map',
      '0:a:0',
      '-c:a',
      'aac',
      '-b:a',
      `${profile.bitrateKbps}k`,
      '-ar',
      String(profile.sampleRateHz),
      '-ac',
      '2',
      '-f',
      'hls',
      '-hls_time',
      String(profile.segmentDurationSeconds),
      '-hls_playlist_type',
      'vod',
      '-hls_segment_filename',
      segmentPattern,
      tempPlaylistPath,
    ];

    try {
      await this.execFfmpeg(args);

      await fs.rm(options.variantDir, { recursive: true, force: true });
      await fs.rename(tempDir, options.variantDir);

      // Verify playlist exists after atomic move
      await fs.access(options.playlistPath);
      void this.evictOldCacheEntries().catch(() => {});

      return options.variantDir;
    } catch (error) {
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
      const message =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`HLS transcoding failed for ${options.filePath}: ${message}`);
      throw new InternalServerErrorException(
        `HLS transcoding failed: ${message}`,
      );
    }
  }

  private execFfmpeg(args: string[]): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const stderrChunks: Buffer[] = [];
      const proc = spawn(this.ffmpegPath, args, {
        stdio: ['ignore', 'ignore', 'pipe'],
      });

      proc.stderr.on('data', (chunk: Buffer) => {
        stderrChunks.push(chunk);
      });

      proc.on('error', (error) => {
        reject(error);
      });

      proc.on('close', (code) => {
        if (code === 0) {
          resolve();
          return;
        }
        const stderrText = Buffer.concat(stderrChunks).toString('utf8').trim();
        reject(
          new Error(
            stderrText || `ffmpeg exited with status code ${code ?? -1}`,
          ),
        );
      });
    });
  }

  private async evictOldCacheEntries(): Promise<void> {
    let entries;
    try {
      entries = await fs.readdir(this.cacheRootDir, { withFileTypes: true });
    } catch {
      return;
    }

    const dirs = entries
      .filter((entry) => entry.isDirectory() && !entry.name.includes('.tmp-'))
      .map((entry) => path.join(this.cacheRootDir, entry.name));

    if (dirs.length <= this.maxCacheEntries) {
      return;
    }

    const stats = await Promise.all(
      dirs.map(async (dirPath) => {
        try {
          const stat = await fs.stat(dirPath);
          return { dirPath, mtimeMs: stat.mtimeMs };
        } catch {
          return { dirPath, mtimeMs: 0 };
        }
      }),
    );

    stats.sort((a, b) => a.mtimeMs - b.mtimeMs);
    const toRemove = stats.slice(0, stats.length - this.maxCacheEntries);

    await Promise.all(
      toRemove.map((item) =>
        fs.rm(item.dirPath, { recursive: true, force: true }).catch(() => {}),
      ),
    );
  }
}
