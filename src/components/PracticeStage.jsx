import React, { useEffect, useRef } from 'react';
import { Mic, RotateCcw, Trash2, AlertCircle } from 'lucide-react';
import { isChinese } from '../modules/Tokenizer.js';

export function PracticeStage({
  tokens,
  tokenStates,
  currentIndex,
  lang,
  showPinyin,
  speechState,
  retryMode,
  onExitRetryMode,
  onTokenClick,
  fullFinal,
  segmentInterim,
  onClearTranscript,
  stats,
}) {
  const currentRef = useRef(null);
  const zh = isChinese(lang);

  // Cuộn mượt tới từ đang đứng nếu vượt khung nhìn
  useEffect(() => {
    if (currentRef.current) {
      currentRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'nearest',
      });
    }
  }, [currentIndex]);

  const progressPct =
    tokens.length > 0 ? Math.min(100, Math.round((Math.min(currentIndex, tokens.length) / tokens.length) * 100)) : 0;

  const statusLabel =
    speechState === 'listening'
      ? 'Đang lắng nghe...'
      : speechState === 'restarting'
        ? 'Tự kết nối lại mic...'
        : speechState === 'error'
          ? 'Lỗi micro'
          : 'Micro đang tắt';

  return (
    <section className="card">
      <div className="stage-header">
        <div className="stage-meta">
          <div className={`status-pill ${speechState}`}>
            <span className="status-dot" />
            <span>{statusLabel}</span>
          </div>

          {retryMode && (
            <button
              type="button"
              className="mode-badge"
              onClick={onExitRetryMode}
              title="Bấm để quay lại đoạn văn gốc"
              style={{ cursor: 'pointer' }}
            >
              <AlertCircle size={13} />
              Chế độ luyện từ sai · Thoát
            </button>
          )}

          <div className="mini-stats">
            <span className="mini-stat correct">✓ {stats.correct}</span>
            <span className="mini-stat wrong">✕ {stats.wrong}</span>
            <span className="mini-stat skip">↷ {stats.skipped}</span>
            <span className="mini-stat neutral">
              {Math.min(currentIndex, tokens.length)}/{tokens.length}
            </span>
          </div>
        </div>

        <div className="legend">
          <span className="legend-item">
            <span className="legend-dot current" /> Đang đọc
          </span>
          <span className="legend-item">
            <span className="legend-dot correct" /> Đúng
          </span>
          <span className="legend-item">
            <span className="legend-dot wrong" /> Sai / thiếu âm
          </span>
          <span className="legend-item">
            <span className="legend-dot skip" /> Bỏ qua
          </span>
        </div>
      </div>

      <div className="progress-track" aria-hidden="true">
        <div className="progress-fill" style={{ width: `${progressPct}%` }} />
      </div>

      <div className={`tokens-stage ${zh ? 'zh' : ''} ${zh && showPinyin ? 'with-pinyin' : ''}`}>
        {tokens.length === 0 ? (
          <div className="token-empty">
            Chưa có văn bản mẫu. Hãy nhập đoạn văn ở phía trên và bấm{' '}
            <strong>Nạp văn bản &amp; Bắt đầu luyện</strong>.
          </div>
        ) : (
          tokens.map((token, idx) => {
            const state = tokenStates[idx];
            const status = state?.status || 'pending';
            const isCurrent = idx === currentIndex;
            const segments = state?.diff?.segments;
            const heard = state?.spoken;
            const showHeardBadge =
              (status === 'wrong' || status === 'partial') &&
              heard &&
              heard !== token.normalized &&
              !state?.isInterim;

            return (
              <React.Fragment key={`${token.index}-${token.word}`}>
                <span
                  className="token-wrap"
                  style={token.spaceAfter && !zh ? { marginRight: '2px' } : undefined}
                >
                  {token.leadingPunct && <span className="punct">{token.leadingPunct}</span>}

                  <button
                    ref={isCurrent ? currentRef : null}
                    type="button"
                    className={`token-btn ${status} ${isCurrent ? 'current' : ''}`}
                    onClick={(e) => onTokenClick(idx, e.currentTarget)}
                    title={
                      showHeardBadge
                        ? `STT nghe được: "${heard}" — Bấm để nghe mẫu & tra nghĩa`
                        : 'Bấm để nghe phát âm & tra nghĩa'
                    }
                  >
                    {zh && showPinyin && token.pinyin && (
                      <span className="token-pinyin">{token.pinyin}</span>
                    )}

                    <span className="token-word">
                      {segments && segments.length > 0 && status !== 'skipped' ? (
                        segments.map((seg, sIdx) => (
                          <span
                            key={sIdx}
                            className={seg.status === 'match' ? 'char-match' : 'char-wrong'}
                          >
                            {seg.text}
                          </span>
                        ))
                      ) : (
                        token.word
                      )}
                    </span>

                    {showHeardBadge && (
                      <span className="token-heard-tip" aria-hidden="true">
                        {heard.length > 10 ? `${heard.slice(0, 9)}…` : heard}
                      </span>
                    )}
                  </button>

                  {token.trailingPunct && <span className="punct">{token.trailingPunct}</span>}
                </span>

                {token.lineBreakAfter && <span className="line-break" aria-hidden="true" />}
              </React.Fragment>
            );
          })
        )}
      </div>

      <div className="stage-hint">
        <span>
          Mẹo: Bấm trực tiếp vào bất kỳ từ nào để nghe phát âm &amp; tra nghĩa nhanh.
        </span>
        {currentIndex >= tokens.length && tokens.length > 0 && (
          <span style={{ color: 'var(--color-correct)', fontWeight: 700 }}>
            Đã đi hết đoạn văn — Bấm “Chấm điểm” để xem tổng kết!
          </span>
        )}
      </div>

      <div style={{ borderTop: '1px solid var(--border)' }} className="transcript-box">
        <div className="transcript-header">
          <div className="transcript-header-left">
            <Mic size={15} color={speechState === 'listening' ? 'var(--color-correct)' : 'var(--text-muted)'} />
            <span>Transcript trực tiếp (những gì mic nghe được)</span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {(fullFinal || segmentInterim) && (
              <button
                type="button"
                className="icon-btn"
                style={{ height: 28, padding: '0 9px', fontSize: '0.76rem' }}
                onClick={onClearTranscript}
                title="Xóa transcript hiển thị"
              >
                <Trash2 size={13} />
                Xóa
              </button>
            )}
            {tokens.length > 0 && (
              <button
                type="button"
                className="icon-btn"
                style={{ height: 28, padding: '0 9px', fontSize: '0.76rem' }}
                onClick={() => onTokenClick(Math.min(currentIndex, tokens.length - 1), null, { speakOnly: true })}
                title="Nghe lại từ hiện tại (Phím R)"
              >
                <RotateCcw size={13} />
                Nghe từ <span className="kbd">R</span>
              </button>
            )}
          </div>
        </div>

        <div className="transcript-content" aria-live="polite">
          {fullFinal || segmentInterim ? (
            <>
              {fullFinal && <span>{fullFinal} </span>}
              {segmentInterim && <span className="transcript-interim">{segmentInterim}</span>}
            </>
          ) : (
            <span className="transcript-placeholder">
              Bấm “Bắt đầu đọc” (hoặc phím Space) rồi đọc to văn bản mẫu. Nội dung mic nghe được sẽ hiển thị tại đây...
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
