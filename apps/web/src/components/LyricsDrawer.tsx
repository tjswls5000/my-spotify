import { useEffect, useMemo, useRef, useState } from 'react';
import type { TrackDto, TrackLyricsDto } from '@my-spotify/shared-types';
import { fetchTrackLyrics, resolveMediaUrl } from '../api/client.ts';
import { CloseIcon, LyricsIcon, MusicNoteIcon } from './Icons.tsx';
import { formatDuration } from '../utils/format.ts';

interface LyricsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  serverBaseUrl: string;
  currentTrack: TrackDto | null;
  positionSeconds: number;
  isAuthLocked: boolean;
  onSeek: (seconds: number) => void;
}

export function LyricsDrawer({
  isOpen,
  onClose,
  serverBaseUrl,
  currentTrack,
  positionSeconds,
  isAuthLocked,
  onSeek,
}: LyricsDrawerProps) {
  const [lyrics, setLyrics] = useState<TrackLyricsDto | null>(null);
  const [loadedTrackId, setLoadedTrackId] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [autoScroll, setAutoScroll] = useState<boolean>(true);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  const trackId = currentTrack?.id ?? null;

  useEffect(() => {
    if (!isOpen || !trackId || isAuthLocked) {
      return;
    }

    const controller = new AbortController();

    fetchTrackLyrics(serverBaseUrl, trackId, controller.signal)
      .then((result) => {
        setLyrics(result);
        setLoadedTrackId(trackId);
        setFetchError(null);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setLyrics(null);
        setLoadedTrackId(trackId);
        setFetchError(
          error instanceof Error
            ? error.message
            : '가사를 불러오지 못했습니다.',
        );
      });

    return () => controller.abort();
  }, [isAuthLocked, isOpen, serverBaseUrl, trackId]);

  const isLoading = Boolean(
    isOpen && trackId && !isAuthLocked && loadedTrackId !== trackId,
  );
  const displayLyrics = loadedTrackId === trackId ? lyrics : null;

  const activeLineIndex = useMemo(() => {
    if (!displayLyrics || !displayLyrics.synced) {
      return -1;
    }

    let activeIdx = -1;
    for (let i = 0; i < displayLyrics.lines.length; i += 1) {
      const line = displayLyrics.lines[i];
      if (line?.timeSeconds !== null && line?.timeSeconds !== undefined) {
        if (positionSeconds + 0.15 >= line.timeSeconds) {
          activeIdx = i;
        } else {
          break;
        }
      }
    }
    return activeIdx;
  }, [displayLyrics, positionSeconds]);

  useEffect(() => {
    if (!isOpen || !autoScroll || activeLineIndex < 0) {
      return;
    }
    activeLineRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
  }, [activeLineIndex, autoScroll, isOpen]);

  if (!isOpen) {
    return null;
  }

  const coverSrc = resolveMediaUrl(
    serverBaseUrl,
    currentTrack?.coverUrl ?? null,
  );

  const sourceLabel = displayLyrics
    ? displayLyrics.source === 'lrc_file'
      ? displayLyrics.synced
        ? '.lrc 싱크 가사'
        : '.lrc 일반 가사'
      : displayLyrics.synced
        ? '내장 싱크 가사'
        : '내장 가사'
    : null;

  return (
    <div
      className="queue-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lyrics-drawer-title"
      onClick={onClose}
    >
      <aside
        className="queue-drawer-panel lyrics-drawer-panel"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="queue-drawer-header">
          <div className="queue-drawer-heading">
            <h2 id="lyrics-drawer-title" className="queue-drawer-title">
              가사
            </h2>
            <span className="queue-drawer-subtitle">
              {sourceLabel ?? 'LRC 싱크 & 내장 가사 지원'}
            </span>
          </div>

          <div className="lyrics-header-actions">
            {displayLyrics?.synced && (
              <button
                id="btn-lyrics-autoscroll"
                type="button"
                className={`lyrics-pill-toggle ${autoScroll ? 'is-active' : ''}`}
                onClick={() => setAutoScroll((prev) => !prev)}
                aria-pressed={autoScroll}
              >
                자동 스크롤
              </button>
            )}
            <button
              id="btn-close-lyrics-drawer"
              type="button"
              className="icon-button"
              onClick={onClose}
              aria-label="가사 패널 닫기"
            >
              <CloseIcon className="icon-md" />
            </button>
          </div>
        </div>

        {currentTrack && (
          <div className="lyrics-track-banner">
            {coverSrc ? (
              <img
                src={coverSrc}
                alt={`${currentTrack.title} cover`}
                className="lyrics-track-cover"
              />
            ) : (
              <div
                className="lyrics-track-cover track-cover-fallback"
                aria-hidden="true"
              >
                <MusicNoteIcon className="icon-sm" />
              </div>
            )}
            <div className="lyrics-track-meta">
              <span className="lyrics-track-title">{currentTrack.title}</span>
              <span className="lyrics-track-artist">
                {currentTrack.artist} · {currentTrack.album}
              </span>
            </div>
          </div>
        )}

        <div className="lyrics-drawer-body">
          {!currentTrack ? (
            <div className="lyrics-empty-state">
              <LyricsIcon className="lyrics-empty-icon" />
              <p>재생 중인 트랙이 없습니다.</p>
              <span>트랙을 재생하면 해당 곡의 가사를 자동으로 불러옵니다.</span>
            </div>
          ) : isLoading ? (
            <div className="lyrics-empty-state">
              <p>가사를 불러오는 중...</p>
            </div>
          ) : fetchError ? (
            <div className="lyrics-empty-state">
              <p>{fetchError}</p>
            </div>
          ) : !displayLyrics ? (
            <div className="lyrics-empty-state">
              <LyricsIcon className="lyrics-empty-icon" />
              <p>이 트랙의 가사 파일을 찾지 못했습니다.</p>
              <span>
                스트리밍 서버의 음원 파일과 같은 이름의{' '}
                <code>.lrc</code> 파일을 같은 폴더에 두거나 오디오 태그에 가사를
                포함하면 자동으로 싱크됩니다.
              </span>
            </div>
          ) : (
            <div className="lyrics-lines-list" role="list">
              {displayLyrics.lines.map((line, index) => {
                const isActive = index === activeLineIndex;
                const isPast =
                  displayLyrics.synced &&
                  activeLineIndex >= 0 &&
                  index < activeLineIndex;
                const isClickable = line.timeSeconds !== null;

                if (isClickable && line.timeSeconds !== null) {
                  const targetSeconds = line.timeSeconds;
                  return (
                    <button
                      key={`${index}-${targetSeconds}`}
                      ref={isActive ? activeLineRef : undefined}
                      type="button"
                      role="listitem"
                      className={`lyric-line is-synced ${
                        isActive ? 'is-active' : ''
                      } ${isPast ? 'is-past' : ''}`}
                      onClick={() => onSeek(targetSeconds)}
                      title={`${formatDuration(targetSeconds)} 위치로 이동`}
                    >
                      <span className="lyric-timestamp mono">
                        {formatDuration(targetSeconds)}
                      </span>
                      <span className="lyric-text">
                        {line.text || '♪'}
                      </span>
                    </button>
                  );
                }

                return (
                  <p key={index} role="listitem" className="lyric-line is-plain">
                    {line.text || '\u00A0'}
                  </p>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
