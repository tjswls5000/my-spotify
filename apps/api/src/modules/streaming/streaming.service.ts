import fs from 'node:fs/promises';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AudioQuality,
  StreamingProtocol,
  type StreamManifestDto,
  type StreamingCapabilitiesDto,
} from '@my-spotify/shared-types';
import { CatalogService } from '../catalog/catalog.service.js';
import {
  getHlsProfile,
  HlsTranscoderService,
  isHlsTranscodeQuality,
} from './hls-transcoder.service.js';

export interface StreamableAudioFile {
  trackId: string;
  filePath: string;
  mimeType: string;
  fileSizeBytes: number;
  fileMtimeMs: number;
}

@Injectable()
export class StreamingService {
  constructor(
    private readonly catalogService: CatalogService,
    private readonly hlsTranscoder: HlsTranscoderService,
  ) {}

  async getCapabilities(): Promise<StreamingCapabilitiesDto> {
    const ffmpegAvailable = await this.hlsTranscoder.isFfmpegAvailable();
    return {
      ffmpegAvailable,
      hlsSupported: ffmpegAvailable,
      qualities: ffmpegAvailable
        ? [AudioQuality.LOSSLESS, AudioQuality.HIGH, AudioQuality.STANDARD]
        : [AudioQuality.LOSSLESS],
    };
  }

  async getStreamableFile(trackId: string): Promise<StreamableAudioFile> {
    const record = await this.catalogService.getTrackRecordById(trackId);

    try {
      const stat = await fs.stat(record.filePath);
      if (!stat.isFile()) {
        throw new NotFoundException('Audio file is not available on disk');
      }

      return {
        trackId: record.id,
        filePath: record.filePath,
        mimeType: record.mimeType,
        fileSizeBytes: stat.size,
        fileMtimeMs: Math.floor(stat.mtimeMs),
      };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new NotFoundException(
        'Audio file was moved or deleted from the streaming server',
      );
    }
  }

  async getManifest(
    trackId: string,
    requestedQuality?: string,
  ): Promise<StreamManifestDto> {
    const track = await this.catalogService.getTrackById(trackId);
    const ffmpegAvailable = await this.hlsTranscoder.isFfmpegAvailable();
    const availableQualities = ffmpegAvailable
      ? [AudioQuality.LOSSLESS, AudioQuality.HIGH, AudioQuality.STANDARD]
      : [AudioQuality.LOSSLESS];
    const expiresAt = new Date(Date.now() + 3_600_000).toISOString();

    const normalizedQuality = requestedQuality?.trim().toLowerCase();

    if (
      normalizedQuality &&
      normalizedQuality !== AudioQuality.LOSSLESS &&
      isHlsTranscodeQuality(normalizedQuality) &&
      ffmpegAvailable
    ) {
      const profile = getHlsProfile(normalizedQuality);
      return {
        trackId: track.id,
        protocol: StreamingProtocol.HLS,
        quality: normalizedQuality,
        manifestUrl: `/api/streaming/${track.id}/hls/${normalizedQuality}/index.m3u8`,
        bitrateKbps: profile.bitrateKbps,
        transcoded: true,
        ffmpegAvailable,
        availableQualities,
        expiresAt,
      };
    }

    return {
      trackId: track.id,
      protocol: StreamingProtocol.PROGRESSIVE,
      quality: track.quality ?? AudioQuality.LOSSLESS,
      manifestUrl: `/api/streaming/${track.id}`,
      bitrateKbps: track.bitrateKbps,
      transcoded: false,
      ffmpegAvailable,
      availableQualities,
      expiresAt,
    };
  }

  async getHlsPlaylist(
    trackId: string,
    rawQuality: string,
    queryToken?: string,
  ): Promise<string> {
    const quality = rawQuality.trim().toLowerCase();
    if (!isHlsTranscodeQuality(quality)) {
      throw new BadRequestException(
        'Unsupported HLS quality. Use "high" (320k) or "standard" (192k).',
      );
    }

    const audio = await this.getStreamableFile(trackId);
    return this.hlsTranscoder.getPlaylistContent({
      trackId: audio.trackId,
      filePath: audio.filePath,
      fileMtimeMs: audio.fileMtimeMs,
      quality,
      queryToken,
    });
  }

  async getHlsSegment(
    trackId: string,
    rawQuality: string,
    segmentName: string,
  ): Promise<{ filePath: string; sizeBytes: number }> {
    const quality = rawQuality.trim().toLowerCase();
    if (!isHlsTranscodeQuality(quality)) {
      throw new BadRequestException(
        'Unsupported HLS quality. Use "high" (320k) or "standard" (192k).',
      );
    }

    const audio = await this.getStreamableFile(trackId);
    return this.hlsTranscoder.getSegmentPath({
      trackId: audio.trackId,
      filePath: audio.filePath,
      fileMtimeMs: audio.fileMtimeMs,
      quality,
      segmentName,
    });
  }
}
