import React from 'react';
import { AlertCircle, CheckCircle2, RotateCcw, Volume2, X } from 'lucide-react';
import { isChinese } from '../modules/Tokenizer.js';

function formatDuration(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return mins > 0 ? `${mins}p ${rem}s` : `${rem}s`;
}

export function ScoreModal({
  isOpen,
  summary,
  lang,
  onClose,
  onSpeakWord,
  onRetryWrongWords,
  onRestartFull,
}) {
  if (!isOpen || !summary) return null;

  const {
    accuracy,
    correctCount,
    wrongCount,
    skippedCount,
    totalCount,
    durationSec,
    wpm,
    reviewTokens,
  } = summary;

  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (accuracy / 100) * circumference;

  const ringColor =
    accuracy >= 85
      ? '#22c55e'
      : accuracy >= 60
        ? '#f59e0b'
        : '#ef4444';

  const praise =
    accuracy >= 90
      ? 'Xuất sắc! Phát âm của bạn rất rõ ràng và chuẩn xác.'
      : accuracy >= 75
        ? 'Rất tốt! Chỉ cần luyện thêm vài từ chưa chuẩn là hoàn hảo.'
        : accuracy >= 50
          ? 'Khởi đầu ổn! Hãy bấm nghe mẫu các từ bị đỏ để sửa âm đuôi và nhấn trọng âm.'
          : 'Đừng nản! Hãy thử nghe chậm ở tốc độ 0.8x rồi đọc lại từng cụm ngắn.';

  const unitLabel = isChinese(lang) ? 'chữ/phút' : 'WPM';

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Bảng chấm điểm tổng kết">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">Tổng kết buổi luyện nói</h2>
            <p className="modal-subtitle">{praise}</p>
          </div>
          <button
            type="button"
            className="banner-close"
            onClick={onClose}
            aria-label="Đóng bảng điểm"
          >
            <X size={20} />
          </button>
        </div>

        <div className="score-hero">
          <div className="score-ring">
            <svg viewBox="0 0 112 112">
              <circle
                cx="56"
                cy="56"
                r={radius}
                fill="none"
                stroke="var(--border)"
                strokeWidth="9"
              />
              <circle
                cx="56"
                cy="56"
                r={radius}
                fill="none"
                stroke={ringColor}
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                style={{ transition: 'stroke-dashoffset 0.6s ease' }}
              />
            </svg>
            <div className="score-ring-value">
              <span className="score-percent" style={{ color: ringColor }}>
                {accuracy}%
              </span>
              <span className="score-label">Chính xác</span>
            </div>
          </div>

          <div className="score-grid">
            <div className="stat-tile correct">
              <div className="stat-tile-value">{correctCount}</div>
              <div className="stat-tile-label">Từ đúng</div>
            </div>
            <div className="stat-tile wrong">
              <div className="stat-tile-value">{wrongCount}</div>
              <div className="stat-tile-label">Sai / thiếu âm</div>
            </div>
            <div className="stat-tile skip">
              <div className="stat-tile-value">{skippedCount}</div>
              <div className="stat-tile-label">Đã bỏ qua</div>
            </div>
            <div className="stat-tile">
              <div className="stat-tile-value">{formatDuration(durationSec)}</div>
              <div className="stat-tile-label">Thời gian</div>
            </div>
            <div className="stat-tile">
              <div className="stat-tile-value">{wpm}</div>
              <div className="stat-tile-label">{unitLabel}</div>
            </div>
            <div className="stat-tile">
              <div className="stat-tile-value">{totalCount}</div>
              <div className="stat-tile-label">Tổng số {isChinese(lang) ? 'chữ' : 'từ'}</div>
            </div>
          </div>
        </div>

        <div className="review-section">
          <h3 className="review-title">
            {reviewTokens.length > 0 ? (
              <>
                <AlertCircle size={18} color="var(--color-wrong)" />
                Danh sách từ cần luyện lại ({reviewTokens.length})
              </>
            ) : (
              <>
                <CheckCircle2 size={18} color="var(--color-correct)" />
                Tuyệt vời! Không có từ nào bị sai hoặc bỏ qua.
              </>
            )}
          </h3>

          {reviewTokens.length > 0 && (
            <div className="review-list">
              {reviewTokens.map((item) => (
                <div
                  key={`${item.index}-${item.word}`}
                  className={`review-word-chip ${item.status}`}
                >
                  <span style={isChinese(lang) ? { fontFamily: 'var(--font-zh)', fontSize: '1.1rem' } : undefined}>
                    {item.word}
                    {isChinese(lang) && item.pinyin && (
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginLeft: 4 }}>
                        ({item.pinyin})
                      </span>
                    )}
                  </span>
                  {item.spoken && item.spoken !== item.normalized && (
                    <span className="review-word-heard">→ {item.spoken}</span>
                  )}
                  <button
                    type="button"
                    className="chip-audio"
                    onClick={() => onSpeakWord(item.word)}
                    title={`Nghe phát âm "${item.word}"`}
                    aria-label={`Nghe phát âm ${item.word}`}
                  >
                    <Volume2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Đóng
          </button>
          <button type="button" className="btn" onClick={onRestartFull}>
            <RotateCcw size={16} />
            Đọc lại toàn bộ
          </button>
          {reviewTokens.length > 0 && (
            <button type="button" className="btn btn-primary" onClick={onRetryWrongWords}>
              <RotateCcw size={16} />
              Luyện lại chỉ các từ sai ({reviewTokens.length})
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
