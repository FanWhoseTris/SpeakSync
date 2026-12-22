import React from 'react';
import { ChevronDown, ChevronUp, FileText, Play } from 'lucide-react';
import { SAMPLE_TEXTS } from '../data/sampleTexts.js';
import { isChinese } from '../modules/Tokenizer.js';

export function InputPanel({
  lang,
  draftText,
  onDraftChange,
  onLoadText,
  onSelectSample,
  isExpanded,
  onToggleExpand,
  tokenCount,
}) {
  const samples = SAMPLE_TEXTS[lang] || SAMPLE_TEXTS['en-US'];

  return (
    <section className="card input-panel">
      <div
        className="input-panel-header"
        onClick={onToggleExpand}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggleExpand();
          }
        }}
      >
        <div className="input-panel-title">
          <FileText size={17} color="var(--color-accent)" />
          <span>Văn bản mẫu luyện đọc</span>
          {tokenCount > 0 && (
            <span className="input-hint" style={{ fontWeight: 500 }}>
              ({tokenCount} {isChinese(lang) ? 'chữ Hán' : 'từ'})
            </span>
          )}
        </div>
        <button
          type="button"
          className="icon-btn"
          style={{ height: 30, padding: '0 8px' }}
          onClick={(e) => {
            e.stopPropagation();
            onToggleExpand();
          }}
        >
          {isExpanded ? (
            <>
              <ChevronUp size={15} /> Thu gọn
            </>
          ) : (
            <>
              <ChevronDown size={15} /> Đổi văn bản
            </>
          )}
        </button>
      </div>

      {isExpanded && (
        <div className="input-panel-body">
          <div className="sample-chips">
            <span className="sample-label">Bài mẫu gợi ý:</span>
            {samples.map((sample) => (
              <button
                key={sample.title}
                type="button"
                className="sample-chip"
                onClick={() => onSelectSample(sample.text)}
              >
                {sample.title}
              </button>
            ))}
          </div>

          <textarea
            className={`passage-textarea ${isChinese(lang) ? 'zh' : ''}`}
            value={draftText}
            onChange={(e) => onDraftChange(e.target.value)}
            placeholder={
              isChinese(lang)
                ? 'Nhập hoặc dán đoạn văn tiếng Trung Giản thể tại đây...'
                : 'Nhập hoặc dán đoạn văn bạn muốn luyện đọc tại đây...'
            }
          />

          <div className="input-actions">
            <span className="input-hint">
              {isChinese(lang)
                ? 'Tự động tách từng chữ Hán và sinh phiên âm Pinyin theo ngữ cảnh.'
                : 'Tự động tách theo từ; giữ hiển thị dấu câu nhưng bỏ qua dấu câu khi chấm phát âm.'}
            </span>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onLoadText}
              disabled={!draftText.trim()}
            >
              <Play size={16} />
              Nạp văn bản &amp; Bắt đầu luyện
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
