import type { AudioQuality, RepeatMode, StreamingProtocol } from './enums.js';

export interface StreamingCapabilitiesDto {
  ffmpegAvailable: boolean;
  hlsSupported: boolean;
  qualities: AudioQuality[];
}

export interface StreamManifestDto {
  trackId: string;
  protocol: StreamingProtocol;
  quality: AudioQuality;
  manifestUrl: string;
  bitrateKbps?: number;
  transcoded: boolean;
  ffmpegAvailable: boolean;
  availableQualities: AudioQuality[];
  expiresAt: string;
}

export interface PlaybackStateDto {
  currentTrackId: string | null;
  isPlaying: boolean;
  positionSeconds: number;
  volume: number;
  isShuffled: boolean;
  repeatMode: RepeatMode;
}
