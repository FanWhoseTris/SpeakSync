import React from 'react';
import { AudioLines, Globe, Keyboard, Moon, Sun, Languages } from 'lucide-react';
import { LANGUAGES } from '../data/sampleTexts.js';
import { isChinese } from '../modules/Tokenizer.js';

export function Header({
  lang,
  onLangChange,
  theme,
  onToggleTheme,
  showPinyin,
  onTogglePinyin,
  onOpenShortcuts,
}) {
  return (
    <header className="app-header">
      <div className="brand">
        <div className="brand-icon" aria-hidden="true">
          <AudioLines size={22} />
        </div>
        <div>
          <h1 className="brand-title">SpeakSync</h1>
          <p className="brand-subtitle">Trợ lý Luyện Nói &amp; Chấm Phát Âm Ngoại Ngữ</p>
        </div>
      </div>

      <div className="header-actions">
        <label className="lang-select-wrap" title="Chọn ngôn ngữ luyện nói">
          <Globe size={16} color="var(--color-accent)" />
          <select
            className="lang-select"
            value={lang}
            onChange={(e) => onLangChange(e.target.value)}
            aria-label="Chọn ngôn ngữ luyện nói"
          >
            {LANGUAGES.map((item) => (
              <option key={item.code} value={item.code}>
                {item.label} ({item.short})
              </option>
            ))}
          </select>
        </label>

        {isChinese(lang) && (
          <button
            type="button"
            className={`icon-btn ${showPinyin ? 'active' : ''}`}
            onClick={onTogglePinyin}
            title="Bật/tắt hiển thị phiên âm Pinyin"
          >
            <Languages size={16} />
            <span>Pinyin</span>
          </button>
        )}

        <button
          type="button"
          className="icon-btn"
          onClick={onOpenShortcuts}
          title="Xem phím tắt & hướng dẫn"
        >
          <Keyboard size={16} />
          <span>Phím tắt</span>
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
          aria-label="Chuyển đổi giao diện sáng tối"
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </div>
    </header>
  );
}
