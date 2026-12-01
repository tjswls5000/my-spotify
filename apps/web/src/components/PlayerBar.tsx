import { useEffect, useRef, useState } from 'react';
import {
  AudioQuality,
  RepeatMode,
  StreamingProtocol,
  type PlaybackStateDto,
  type StreamingCapabilitiesDto,
  type TrackDto,
} from '@my-spotify/shared-types';
import { resolveMediaUrl } from '../api/client.ts';
import {
  CheckIcon,
  HeartIcon,
  KeyboardIcon,
  LyricsIcon,
  MusicNoteIcon,
  PauseIcon,
  PlayIcon,
  QueueListIcon,
  RepeatIcon,
  ShuffleIcon,
  SkipNextIcon,
  SkipPrevIcon,
  SlidersIcon,
  VolumeIcon,
} from './Icons.tsx';
import { formatDuration } from '../utils/format.ts';

export interface ActiveStreamMeta {
  protocol: StreamingProtocol;
  quality: AudioQuality;
  bitrateKbps?: number;
  transcoded: boolean;
}

interface PlayerBarProps {
  currentTrack: TrackDto | null;
  serverBaseUrl: string;
  playback: PlaybackStateDto;
  durationSeconds: number;
  isBuffering: boolean;
  playbackError: string | null;
  queueCount: number;
  isQueueOpen: boolean;
  isLyricsOpen: boolean;
  preferredQuality: AudioQuality;
  streamingCapabilities: StreamingCapabilitiesDto;
  activeStreamMeta: ActiveStreamMeta | null;
  onSelectQuality: (quality: AudioQuality) => void;
  onToggleQueue: () => void;
  onToggleLyrics: () => void;
  onOpenShortcuts: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
  onToggleLike: () => void;
}

interface QualityOption {
  quality: AudioQuality;
  label: string;
  shortLabel: string;
  description: string;
  requiresHls: boolean;
}

const QUALITY_OPTIONS: QualityOption[] = [
  {
    quality: AudioQuality.LOSSLESS,
    label: '원본 (Lossless / Direct)',
    shortLabel: '원본',
    description: '트랜스코딩 없이 서버 원본 파일 직접 스트리밍',
    requiresHls: false,
  },
  {
    quality: AudioQuality.HIGH,
    label: '고음질 (320kbps HLS)',
    shortLabel: '320k',
    description: 'ffmpeg AAC 320k · 48kHz 세그먼트 스트리밍',
    requiresHls: true,
  },
  {
    quality: AudioQuality.STANDARD,
    label: '표준 음질 (192kbps HLS)',
    shortLabel: '192k',
    description: '데이터 절약 · ffmpeg AAC 192k 세그먼트 스트리밍',
    requiresHls: true,
  },
];

export function PlayerBar({
  currentTrack,
  serverBaseUrl,
  playback,
  durationSeconds,
  isBuffering,
  playbackError,
  queueCount,
  isQueueOpen,
  isLyricsOpen,
  preferredQuality,
  streamingCapabilities,
  activeStreamMeta,
  onSelectQuality,
  onToggleQueue,
  onToggleLyrics,
  onOpenShortcuts,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleShuffle,
  onCycleRepeat,
  onVolumeChange,
  onToggleMute,
  onToggleLike,
}: PlayerBarProps) {
  const [isQualityMenuOpen, setIsQualityMenuOpen] = useState(false);
  const qualityMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isQualityMenuOpen) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (
        qualityMenuRef.current &&
        !qualityMenuRef.current.contains(event.target as Node)
      ) {
        setIsQualityMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsQualityMenuOpen(false);
      }
    };

    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isQualityMenuOpen]);

  const duration = durationSeconds || currentTrack?.durationSeconds || 0;
  const progressPercent =
    duration > 0 ? Math.min(100, (playback.positionSeconds / duration) * 100) : 0;
  const volumePercent = Math.round(playback.volume * 100);
  const coverSrc = resolveMediaUrl(serverBaseUrl, currentTrack?.coverUrl ?? null);

  const isHlsActive = activeStreamMeta?.protocol === StreamingProtocol.HLS;
  const qualityButtonLabel = (() => {
    if (isHlsActive && activeStreamMeta?.bitrateKbps) {
      return `${activeStreamMeta.bitrateKbps}k`;
    }
    if (preferredQuality === AudioQuality.LOSSLESS) {
      if (currentTrack?.quality === AudioQuality.LOSSLESS) {
        return 'FLAC';
      }
      if (currentTrack?.bitrateKbps) {
        return `${currentTrack.bitrateKbps}k`;
      }
      return '원본';
    }
    const matched = QUALITY_OPTIONS.find(
      (opt) => opt.quality === preferredQuality,
    );
    return matched?.shortLabel ?? '원본';
  })();

  return (
    <footer className="player-bar" aria-label="Audio playback controls">
      <div className="player-now-playing">
        {currentTrack ? (
          <>
            {coverSrc ? (
              <img
                src={coverSrc}
                alt={`${currentTrack.title} cover`}
                className="player-cover"
              />
            ) : (
              <div
                className="player-cover player-cover-fallback"
                aria-hidden="true"
              >
                <MusicNoteIcon className="icon-md" />
              </div>
            )}
            <div className="player-track-meta">
              <span className="player-track-title">{currentTrack.title}</span>
              <span className="player-track-artist">
                {playbackError
                  ? playbackError
                  : isBuffering
                    ? isHlsActive
                      ? 'HLS 트랜스코딩 · 버퍼링 중...'
                      : '스트리밍 버퍼링 중...'
                    : currentTrack.artist}
              </span>
            </div>
            <button
              id="btn-player-like"
              type="button"
              className={`icon-button ${currentTrack.isLiked ? 'is-accent' : ''}`}
              onClick={onToggleLike}
              aria-label={
                currentTrack.isLiked ? '현재 곡 좋아요 취소' : '현재 곡 좋아요'
              }
              aria-pressed={currentTrack.isLiked}
            >
              <HeartIcon className="icon-sm" filled={currentTrack.isLiked} />
            </button>
          </>
        ) : (
          <span className="player-empty">
            서버에 스캔된 트랙을 클릭해 재생하세요
          </span>
        )}
      </div>

      <div className="player-center">
        <div className="transport-controls">
          <button
            id="btn-player-shuffle"
            type="button"
            className={`icon-button ${playback.isShuffled ? 'is-accent' : ''}`}
            onClick={onToggleShuffle}
            aria-label="셔플 토글"
            aria-pressed={playback.isShuffled}
            title="셔플 (S)"
          >
            <ShuffleIcon className="icon-sm" />
          </button>

          <button
            id="btn-player-prev"
            type="button"
            className="icon-button"
            disabled={!currentTrack}
            onClick={onPrev}
            aria-label="이전 트랙"
            title="이전 트랙 (P)"
          >
            <SkipPrevIcon className="icon-md" />
          </button>

          <button
            id="btn-player-toggle"
            type="button"
            className="btn-player-play"
            disabled={!currentTrack}
            onClick={onTogglePlay}
            aria-label={playback.isPlaying ? '일시정지' : '재생'}
            title={playback.isPlaying ? '일시정지 (Space / K)' : '재생 (Space / K)'}
          >
            {playback.isPlaying ? (
              <PauseIcon className="icon-sm" />
            ) : (
              <PlayIcon className="icon-sm play-offset" />
            )}
          </button>

          <button
            id="btn-player-next"
            type="button"
            className="icon-button"
            disabled={!currentTrack}
            onClick={onNext}
            aria-label="다음 트랙"
            title="다음 트랙 (N)"
          >
            <SkipNextIcon className="icon-md" />
          </button>

          <button
            id="btn-player-repeat"
            type="button"
            className={`icon-button repeat-btn ${
              playback.repeatMode !== RepeatMode.OFF ? 'is-accent' : ''
            }`}
            onClick={onCycleRepeat}
            aria-label={`반복 모드: ${playback.repeatMode}`}
            title={`반복 모드: ${playback.repeatMode} (R)`}
          >
            <RepeatIcon className="icon-sm" />
            {playback.repeatMode === RepeatMode.ONE && (
              <span className="repeat-one-badge">1</span>
            )}
          </button>
        </div>

        <div className="progress-bar-row">
          <span className="time-label mono">
            {formatDuration(playback.positionSeconds)}
          </span>
          <input
            id="player-seek-slider"
            type="range"
            className="range-slider"
            min={0}
            max={duration || 100}
            step={0.5}
            value={Math.min(playback.positionSeconds, duration || 100)}
            onChange={(event) => onSeek(Number(event.target.value))}
            disabled={!currentTrack}
            aria-label="재생 위치 탐색"
            style={{
              ['--range-progress' as string]: `${progressPercent}%`,
            }}
          />
          <span className="time-label mono">{formatDuration(duration)}</span>
        </div>
      </div>

      <div className="player-right">
        <div className="quality-selector-wrap" ref={qualityMenuRef}>
          <button
            id="btn-player-quality"
            type="button"
            className={`quality-trigger-btn ${
              preferredQuality === AudioQuality.LOSSLESS ? 'is-lossless' : 'is-hls'
            }`}
            onClick={() => setIsQualityMenuOpen((prev) => !prev)}
            aria-haspopup="menu"
            aria-expanded={isQualityMenuOpen}
            title="스트리밍 음질 및 HLS 트랜스코딩 설정"
          >
            <SlidersIcon className="icon-xs" />
            <span>{qualityButtonLabel}</span>
            {isHlsActive && <span className="quality-protocol-tag">HLS</span>}
          </button>

          {isQualityMenuOpen && (
            <div
              className="quality-popover"
              role="menu"
              aria-label="스트리밍 음질 선택"
            >
              <div className="quality-popover-header">
                <span className="quality-popover-title">스트리밍 음질</span>
                <span className="quality-popover-status">
                  {streamingCapabilities.hlsSupported
                    ? 'ffmpeg HLS 활성'
                    : 'Direct 전용'}
                </span>
              </div>

              {QUALITY_OPTIONS.map((option) => {
                const isDisabled =
                  option.requiresHls && !streamingCapabilities.hlsSupported;
                const isSelected = preferredQuality === option.quality;

                return (
                  <button
                    key={option.quality}
                    id={`btn-quality-${option.quality}`}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    disabled={isDisabled}
                    className={`quality-option-btn ${
                      isSelected ? 'is-selected' : ''
                    }`}
                    onClick={() => {
                      onSelectQuality(option.quality);
                      setIsQualityMenuOpen(false);
                    }}
                  >
                    <span className="quality-option-copy">
                      <span className="quality-option-label">{option.label}</span>
                      <span className="quality-option-desc">
                        {isDisabled
                          ? '서버에 ffmpeg가 설치되어 있지 않습니다'
                          : option.description}
                      </span>
                    </span>
                    {isSelected && (
                      <CheckIcon className="icon-xs quality-option-check" />
                    )}
                  </button>
                );
              })}

              <p className="quality-popover-footnote">
                재생 중 음질을 변경해도 현재 재생 위치에서 자연스럽게 이어집니다.
              </p>
            </div>
          )}
        </div>

        <button
          id="btn-player-lyrics"
          type="button"
          className={`icon-button ${isLyricsOpen ? 'is-accent' : ''}`}
          onClick={onToggleLyrics}
          aria-label="가사 패널 열기"
          aria-pressed={isLyricsOpen}
          title="가사 (.lrc 싱크 · L)"
        >
          <LyricsIcon className="icon-sm" />
        </button>

        <button
          id="btn-player-queue"
          type="button"
          className={`icon-button queue-toggle-btn ${
            isQueueOpen ? 'is-accent' : ''
          }`}
          onClick={onToggleQueue}
          aria-label="재생 대기열 열기"
          aria-pressed={isQueueOpen}
          title={
            queueCount > 0
              ? `재생 대기열 (${queueCount}곡 대기 중 · Q)`
              : '재생 대기열 (Q)'
          }
        >
          <QueueListIcon className="icon-sm" />
          {queueCount > 0 && (
            <span className="queue-btn-badge mono">
              {queueCount > 99 ? '99+' : queueCount}
            </span>
          )}
        </button>

        <button
          id="btn-player-shortcuts"
          type="button"
          className="icon-button"
          onClick={onOpenShortcuts}
          aria-label="키보드 단축키 안내"
          title="키보드 단축키 (?)"
        >
          <KeyboardIcon className="icon-sm" />
        </button>

        <div className="volume-control">
          <button
            id="btn-player-mute"
            type="button"
            className="icon-button"
            onClick={onToggleMute}
            aria-label={playback.volume === 0 ? '음소거 해제' : '음소거'}
            title="음소거 (M)"
          >
            <VolumeIcon className="icon-sm" muted={playback.volume === 0} />
          </button>
          <input
            id="player-volume-slider"
            type="range"
            className="range-slider volume-slider"
            min={0}
            max={100}
            value={volumePercent}
            onChange={(event) => onVolumeChange(Number(event.target.value) / 100)}
            aria-label="볼륨 조절"
            style={{
              ['--range-progress' as string]: `${volumePercent}%`,
            }}
          />
        </div>
      </div>
    </footer>
  );
}
