import React from 'react';
import { Keyboard, X } from 'lucide-react';

const SHORTCUTS = [
  { keys: 'Space', desc: 'Bật / Tắt Micro thu âm (khi không gõ trong ô văn bản)' },
  { keys: '←', desc: 'Lùi lại từ đã đọc sai gần nhất (hoặc từ ngay trước đó)' },
  { keys: '→', desc: 'Đánh dấu bỏ qua từ hiện tại và chuyển sang từ kế tiếp' },
  { keys: 'R', desc: 'Nghe phát âm mẫu của từ đang đứng' },
  { keys: 'Esc', desc: 'Đóng cửa sổ tra nghĩa hoặc hộp thoại đang mở' },
];

export function ShortcutsModal({ isOpen, onClose }) {
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Phím tắt và hướng dẫn">
      <div className="modal-card" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <Keyboard size={21} color="var(--color-accent)" />
              Phím tắt tiện lợi
            </h2>
            <p className="modal-subtitle">Thao tác nhanh khi luyện đọc mà không cần rời mắt khỏi câu mẫu.</p>
          </div>
          <button
            type="button"
            className="banner-close"
            onClick={onClose}
            aria-label="Đóng hướng dẫn phím tắt"
          >
            <X size={20} />
          </button>
        </div>

        <div className="shortcut-list">
          {SHORTCUTS.map((item) => (
            <div key={item.keys} className="shortcut-row">
              <span style={{ color: 'var(--text-secondary)' }}>{item.desc}</span>
              <span className="kbd" style={{ fontSize: '0.82rem', padding: '3px 9px' }}>
                {item.keys}
              </span>
            </div>
          ))}
        </div>

        <div className="status-banner info" style={{ marginTop: 4 }}>
          <div className="status-banner-left">
            <span style={{ fontSize: '0.84rem' }}>
              <strong>Lưu ý micro &amp; trình duyệt:</strong> Web Speech API hoạt động tốt nhất trên{' '}
              <strong>Google Chrome</strong> hoặc <strong>Microsoft Edge</strong> với kết nối Internet ổn định.
            </span>
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );
}
