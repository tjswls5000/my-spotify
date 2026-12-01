import { useEffect } from 'react';

interface UseKeyboardShortcutsOptions {
  disabled: boolean;
  hasActiveTrack: boolean;
  onTogglePlay: () => void;
  onSeekRelative: (deltaSeconds: number) => void;
  onNextTrack: () => void;
  onPrevTrack: () => void;
  onAdjustVolume: (delta: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLyrics: () => void;
  onToggleQueue: () => void;
  onFocusSearch: () => void;
  onToggleShortcutsModal: () => void;
  onEscape: () => void;
}

function isEditableElement(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) {
    return false;
  }
  return (
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    el.isContentEditable
  );
}

export function useKeyboardShortcuts({
  disabled,
  hasActiveTrack,
  onTogglePlay,
  onSeekRelative,
  onNextTrack,
  onPrevTrack,
  onAdjustVolume,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onToggleLyrics,
  onToggleQueue,
  onFocusSearch,
  onToggleShortcutsModal,
  onEscape,
}: UseKeyboardShortcutsOptions): void {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      if (event.key === 'Escape') {
        onEscape();
        return;
      }

      if (isEditableElement(event.target)) {
        return;
      }

      if (event.key === '?') {
        event.preventDefault();
        onToggleShortcutsModal();
        return;
      }

      if (disabled) {
        return;
      }

      const lowerKey = event.key.toLowerCase();

      if (event.code === 'Space' || lowerKey === 'k') {
        if (!hasActiveTrack) {
          return;
        }
        event.preventDefault();
        onTogglePlay();
        return;
      }

      if (event.key === 'ArrowLeft') {
        if (!hasActiveTrack) {
          return;
        }
        event.preventDefault();
        onSeekRelative(event.shiftKey ? -15 : -5);
        return;
      }

      if (event.key === 'ArrowRight') {
        if (!hasActiveTrack) {
          return;
        }
        event.preventDefault();
        onSeekRelative(event.shiftKey ? 15 : 5);
        return;
      }

      if (event.key === 'ArrowUp') {
        event.preventDefault();
        onAdjustVolume(0.05);
        return;
      }

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        onAdjustVolume(-0.05);
        return;
      }

      switch (lowerKey) {
        case 'n':
          if (hasActiveTrack) {
            event.preventDefault();
            onNextTrack();
          }
          break;
        case 'p':
          if (hasActiveTrack) {
            event.preventDefault();
            onPrevTrack();
          }
          break;
        case 'm':
          event.preventDefault();
          onToggleMute();
          break;
        case 's':
          event.preventDefault();
          onToggleShuffle();
          break;
        case 'r':
          event.preventDefault();
          onCycleRepeat();
          break;
        case 'l':
          event.preventDefault();
          onToggleLyrics();
          break;
        case 'q':
          event.preventDefault();
          onToggleQueue();
          break;
        case '/':
          event.preventDefault();
          onFocusSearch();
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    disabled,
    hasActiveTrack,
    onAdjustVolume,
    onCycleRepeat,
    onEscape,
    onFocusSearch,
    onNextTrack,
    onPrevTrack,
    onSeekRelative,
    onToggleLyrics,
    onToggleMute,
    onTogglePlay,
    onToggleQueue,
    onToggleShortcutsModal,
    onToggleShuffle,
  ]);
}
