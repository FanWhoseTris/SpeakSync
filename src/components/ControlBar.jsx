import React from 'react';
import {
  Award,
  BookOpen,
  Mic,
  MicOff,
  RotateCcw,
  SkipForward,
  Square,
  Undo2,
  Volume2,
} from 'lucide-react';
import { SPEECH_RATES } from '../data/sampleTexts.js';

export function ControlBar({
  isListening,
  isSpeaking,
  speechSupported,
  hasTokens,
  canSkip,
  canPrevWrong,
  speechRate,
  onRateChange,
  onToggleMic,
  onSkip,
  onPrevWrong,
  onFinishAndScore,
  onPlayAll,
  onPlayCurrentWord,
  onStopTTS,
  onLookupCurrent,
  onResetSession,
}) {
  return (
    <section className="card control-bar">
      <div className="control-row">
        <div className="control-group">
          <button
            type="button"
            className={`btn btn-mic ${isListening ? 'listening' : ''}`}
            onClick={onToggleMic}
            disabled={!hasTokens || !speechSupported}
            title="Bật hoặc tắt micro (Phím Space)"
          >
            {isListening ? <MicOff size={18} /> : <Mic size={18} />}
            <span>{isListening ? 'Dừng Micro' : 'Bắt đầu đọc'}</span>
            <span
              className="kbd"
              style={{
                background: 'rgba(255,255,255,0.2)',
                borderColor: 'rgba(255,255,255,0.35)',
                color: '#fff',
              }}
            >
              Space
            </span>
          </button>

          <button
            type="button"
            className="btn btn-retry"
            onClick={onPrevWrong}
            disabled={!hasTokens || !canPrevWrong}
            title="Lùi lại từ đã đọc sai gần nhất hoặc từ trước đó (Phím mũi tên trái)"
          >
            <Undo2 size={16} />
            <span>Lùi lại từ sai</span>
            <span className="kbd">←</span>
          </button>

          <button
            type="button"
            className="btn btn-skip"
            onClick={onSkip}
            disabled={!hasTokens || !canSkip}
            title="Đánh dấu từ hiện tại là Đã bỏ qua và sang từ tiếp theo (Phím mũi tên phải)"
          >
            <SkipForward size={16} />
            <span>Bỏ qua từ</span>
            <span className="kbd">→</span>
          </button>
        </div>

        <div className="control-group">
          <button
            type="button"
            className="btn btn-score"
            onClick={onFinishAndScore}
            disabled={!hasTokens}
            title="Dừng micro và xem bảng chấm điểm tổng kết"
          >
            <Award size={17} />
            <span>Chấm điểm</span>
          </button>

          <button
            type="button"
            className="btn"
            onClick={onResetSession}
            disabled={!hasTokens}
            title="Đặt lại trạng thái luyện đọc từ đầu"
          >
            <RotateCcw size={16} />
            <span>Làm lại</span>
          </button>
        </div>
      </div>

      <div
        className="control-row"
        style={{ paddingTop: 12, borderTop: '1px solid var(--border)' }}
      >
        <div className="control-group">
          {isSpeaking ? (
            <button type="button" className="btn btn-retry" onClick={onStopTTS}>
              <Square size={15} />
              <span>Dừng đọc mẫu</span>
            </button>
          ) : (
            <button
              type="button"
              className="btn"
              onClick={onPlayAll}
              disabled={!hasTokens}
            >
              <Volume2 size={16} color="var(--color-accent)" />
              <span>Nghe cả đoạn</span>
            </button>
          )}

          <div className="rate-group" role="group" aria-label="Tốc độ đọc mẫu">
            {SPEECH_RATES.map((rate) => (
              <button
                key={rate}
                type="button"
                className={`rate-btn ${speechRate === rate ? 'active' : ''}`}
                onClick={() => onRateChange(rate)}
              >
                {rate.toFixed(1)}x
              </button>
            ))}
          </div>
        </div>

        <div className="control-group">
          <button
            type="button"
            className="btn"
            onClick={onPlayCurrentWord}
            disabled={!hasTokens}
            title="Nghe lại phát âm của từ hiện tại (Phím R)"
          >
            <RotateCcw size={15} color="var(--color-accent)" />
            <span>Nghe từ</span>
            <span className="kbd">R</span>
          </button>

          <button
            type="button"
            className="btn"
            onClick={onLookupCurrent}
            disabled={!hasTokens}
            title="Tra nghĩa và nghe từ đang đứng"
          >
            <BookOpen size={16} color="var(--color-accent)" />
            <span>Tra nghĩa từ hiện tại</span>
          </button>
        </div>
      </div>
    </section>
  );
}
