import React from 'react';
import { AlertTriangle, Mic, Trash2 } from 'lucide-react';

export function TranscriptPanel({
  speechState,
  fullFinal,
  segmentInterim,
  mismatch,
  onClearTranscript,
}) {
  return (
    <section className="card transcript-card">
      <div className="transcript-header">
        <div className="transcript-header-left">
          <Mic
            size={15}
            color={speechState === 'listening' ? 'var(--color-correct)' : 'var(--text-muted)'}
          />
          <span>Transcript trực tiếp</span>
        </div>
        {(fullFinal || segmentInterim) && (
          <button
            type="button"
            className="icon-btn transcript-clear-btn"
            onClick={onClearTranscript}
            title="Xóa transcript hiển thị"
          >
            <Trash2 size={13} />
            Xóa
          </button>
        )}
      </div>

      {mismatch && (
        <div className="mismatch-inline" role="status" aria-live="polite">
          <AlertTriangle size={14} className="mismatch-icon" />
          <span>{mismatch.message}</span>
        </div>
      )}

      <div className="transcript-content" aria-live="polite">
        {fullFinal || segmentInterim ? (
          <>
            {fullFinal && <span>{fullFinal} </span>}
            {segmentInterim && <span className="transcript-interim">{segmentInterim}</span>}
          </>
        ) : (
          <span className="transcript-placeholder">
            Bấm “Bắt đầu đọc” (hoặc phím Space) rồi đọc to văn bản mẫu. Nội dung mic nghe được sẽ
            hiển thị tại đây...
          </span>
        )}
      </div>
    </section>
  );
}
