import { CloseIcon, KeyboardIcon } from './Icons.tsx';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ShortcutItem {
  keys: string[];
  label: string;
}

interface ShortcutGroup {
  title: string;
  items: ShortcutItem[];
}

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: '재생 제어',
    items: [
      { keys: ['Space', 'K'], label: '재생 / 일시정지' },
      { keys: ['←', '→'], label: '5초 뒤로 / 앞으로 탐색' },
      { keys: ['Shift', '← / →'], label: '15초 뒤로 / 앞으로 탐색' },
      { keys: ['N'], label: '다음 트랙' },
      { keys: ['P'], label: '이전 트랙' },
      { keys: ['S'], label: '셔플 토글' },
      { keys: ['R'], label: '반복 모드 전환 (끄기 → 전체 → 한 곡)' },
    ],
  },
  {
    title: '볼륨 & 화면',
    items: [
      { keys: ['↑', '↓'], label: '볼륨 5% 올리기 / 내리기' },
      { keys: ['M'], label: '음소거 토글' },
      { keys: ['L'], label: '가사(.lrc) 패널 열기 / 닫기' },
      { keys: ['Q'], label: '재생 대기열 열기 / 닫기' },
      { keys: ['/'], label: '트랙 검색창 포커스' },
      { keys: ['?'], label: '키보드 단축키 안내 열기 / 닫기' },
      { keys: ['Esc'], label: '열린 모달 · 패널 닫기' },
    ],
  },
];

export function ShortcutsModal({ isOpen, onClose }: ShortcutsModalProps) {
  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-modal-title"
      onClick={onClose}
    >
      <div
        className="modal-card shortcuts-modal-card"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <div className="shortcuts-header-title">
            <KeyboardIcon className="icon-md" />
            <div>
              <h2 id="shortcuts-modal-title" className="modal-title">
                키보드 단축키
              </h2>
              <p className="modal-subtitle">
                입력창에 포커스되지 않은 상태에서 바로 사용할 수 있습니다.
              </p>
            </div>
          </div>
          <button
            id="btn-close-shortcuts-modal"
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="단축키 안내 닫기"
          >
            <CloseIcon className="icon-md" />
          </button>
        </div>

        <div className="modal-body shortcuts-grid">
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group.title} className="shortcuts-group">
              <h3 className="shortcuts-group-title">{group.title}</h3>
              <ul className="shortcuts-list">
                {group.items.map((item) => (
                  <li key={item.label} className="shortcut-row">
                    <span className="shortcut-label">{item.label}</span>
                    <span className="shortcut-keys">
                      {item.keys.map((key) => (
                        <kbd key={key} className="kbd-cap mono">
                          {key}
                        </kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
