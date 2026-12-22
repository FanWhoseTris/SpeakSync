/**
 * Controller bọc Web Speech API (SpeechRecognition / webkitSpeechRecognition).
 * Hỗ trợ:
 * - continuous = true, interimResults = true
 * - Tự động khởi động lại mic (auto-restart) khi trình duyệt tự ngắt phiên
 * - Snapshot offset (resetAnchor) để khi bấm Bỏ qua / Lùi lại / Nhảy từ,
 *   lịch sử STT cũ không ghi đè lên từ mới.
 */

const FATAL_ERRORS = new Set(['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported']);

const ERROR_MESSAGES = {
  'not-allowed':
    'Chưa được cấp quyền micro. Vui lòng nhấn vào biểu tượng ổ khóa trên thanh địa chỉ trình duyệt để cho phép Micro rồi thử lại.',
  'service-not-allowed':
    'Dịch vụ nhận diện giọng nói bị chặn bởi trình duyệt. Hãy kiểm tra quyền micro hoặc mở trang trên localhost / HTTPS.',
  'audio-capture':
    'Không tìm thấy micro hoặc thiết bị đang bị ứng dụng khác sử dụng. Hãy kiểm tra kết nối micro và thử lại.',
  network:
    'Lỗi kết nối mạng khi nhận diện giọng nói. Web Speech API trên Chrome/Edge cần kết nối Internet ổn định.',
  'language-not-supported':
    'Ngôn ngữ đang chọn chưa được trình duyệt hỗ trợ nhận diện giọng nói.',
  'no-speech': 'Không nghe thấy giọng nói. Hệ thống vẫn đang lắng nghe...',
  aborted: 'Phiên ghi âm tạm dừng và đang kết nối lại...',
};

export function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function isSpeechSupported() {
  return Boolean(getSpeechRecognitionCtor());
}

export class SpeechController {
  constructor({ onResult, onStateChange, onError, onNotice } = {}) {
    this.onResult = onResult || (() => {});
    this.onStateChange = onStateChange || (() => {});
    this.onError = onError || (() => {});
    this.onNotice = onNotice || (() => {});

    this.recognition = null;
    this.lang = 'en-US';
    this.shouldListen = false;
    this.isActive = false;
    this.restartTimer = null;
    this.consecutiveRestarts = 0;
    this.lastRestartAt = 0;

    // Quản lý transcript cộng dồn xuyên suốt các lần auto-restart
    this.committedFinal = ''; // Văn bản final của các phiên recognition trước
    this.currentSessionFinal = ''; // Văn bản final trong phiên recognition hiện tại
    this.currentSessionInterim = ''; // Văn bản interim trong phiên hiện tại

    // Mốc cắt để tính phần mới kể từ lần người dùng bấm Skip / Prev / Jump gần nhất
    this.anchorOffset = 0;
  }

  getFullFinalText() {
    return `${this.committedFinal}${this.currentSessionFinal}`;
  }

  getFullTranscript() {
    return `${this.committedFinal}${this.currentSessionFinal}${this.currentSessionInterim}`;
  }

  setLang(lang) {
    this.lang = lang;
    if (this.shouldListen && this.recognition) {
      // Khởi động lại sạch với ngôn ngữ mới
      this._commitCurrentSession();
      this._stopInstance();
      this._scheduleRestart(120);
    }
  }

  /**
   * Đặt mốc cắt transcript tại thời điểm hiện tại.
   * Những từ đã nói trước mốc này sẽ không bị căn chỉnh lại vào từ mới.
   */
  resetAnchor() {
    this._commitCurrentSession();
    this.anchorOffset = this.committedFinal.length;
    this.currentSessionInterim = '';
    // Restart nhẹ instance nếu đang lắng nghe để tránh Google STT tiếp tục nối cùng 1 interim cũ
    if (this.shouldListen && this.recognition) {
      this._stopInstance();
      this._scheduleRestart(90);
    }
  }

  /**
   * Xóa toàn bộ transcript tích lũy (khi nạp đoạn mới hoặc làm lại từ đầu).
   */
  clearAll() {
    this.committedFinal = '';
    this.currentSessionFinal = '';
    this.currentSessionInterim = '';
    this.anchorOffset = 0;
  }

  start(lang) {
    if (lang) this.lang = lang;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      this.onError({
        code: 'unsupported',
        fatal: true,
        message:
          'Trình duyệt hiện tại không hỗ trợ Web Speech API. Vui lòng sử dụng Google Chrome hoặc Microsoft Edge phiên bản mới nhất.',
      });
      this.onStateChange('error');
      return false;
    }

    this.shouldListen = true;
    this.consecutiveRestarts = 0;
    this._clearRestartTimer();
    this._launchInstance();
    return true;
  }

  stop() {
    this.shouldListen = false;
    this._clearRestartTimer();
    this._commitCurrentSession();
    this.currentSessionInterim = '';
    this._stopInstance();
    this.isActive = false;
    this.onStateChange('idle');
  }

  destroy() {
    this.stop();
    this.onResult = () => {};
    this.onStateChange = () => {};
    this.onError = () => {};
    this.onNotice = () => {};
  }

  _commitCurrentSession() {
    if (this.currentSessionFinal) {
      const needsSpace =
        this.committedFinal.length > 0 &&
        !/\s$/.test(this.committedFinal) &&
        !this.lang.startsWith('zh');
      this.committedFinal += (needsSpace ? ' ' : '') + this.currentSessionFinal;
      this.currentSessionFinal = '';
    }
  }

  _clearRestartTimer() {
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
  }

  _stopInstance() {
    if (!this.recognition) return;
    const rec = this.recognition;
    this.recognition = null;
    // Gỡ handlers để không kích hoạt restart chồng chéo
    rec.onstart = null;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    try {
      rec.stop();
    } catch {
      try {
        rec.abort();
      } catch {
        // ignore
      }
    }
  }

  _scheduleRestart(delayMs = 180) {
    this._clearRestartTimer();
    if (!this.shouldListen) return;

    const now = Date.now();
    if (now - this.lastRestartAt < 800) {
      this.consecutiveRestarts++;
    } else {
      this.consecutiveRestarts = 0;
    }
    this.lastRestartAt = now;

    // Backoff nhẹ nếu trình duyệt ngắt liên tục
    const backoff = this.consecutiveRestarts > 5 ? 900 : Math.min(delayMs + this.consecutiveRestarts * 120, 700);
    if (this.consecutiveRestarts > 12) {
      this.shouldListen = false;
      this.onError({
        code: 'restart-limit',
        fatal: true,
        message: 'Phiên micro bị ngắt quá nhiều lần. Vui lòng bấm Bật Micro để thử lại.',
      });
      this.onStateChange('error');
      return;
    }

    this.onStateChange('restarting');
    this.restartTimer = setTimeout(() => {
      if (this.shouldListen) {
        this._launchInstance();
      }
    }, backoff);
  }

  _launchInstance() {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || !this.shouldListen) return;

    this._stopInstance();
    this._commitCurrentSession();
    this.currentSessionInterim = '';

    const rec = new Ctor();
    rec.lang = this.lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      this.isActive = true;
      this.onStateChange('listening');
    };

    rec.onresult = (event) => {
      this.consecutiveRestarts = 0;
      let sessionFinal = '';
      let sessionInterim = '';
      const sep = this.lang.startsWith('zh') ? '' : ' ';

      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0]?.transcript || '';
        if (res.isFinal) {
          sessionFinal += (sessionFinal && !/\s$/.test(sessionFinal) ? sep : '') + transcript.trim();
        } else {
          sessionInterim += (sessionInterim && !/\s$/.test(sessionInterim) ? sep : '') + transcript.trim();
        }
      }

      this.currentSessionFinal = sessionFinal;
      this.currentSessionInterim = sessionInterim;

      const fullFinal = this.getFullFinalText();
      const segmentFinal = fullFinal.slice(this.anchorOffset).trim();
      const segmentInterim = sessionInterim.trim();

      const fullTranscript = [fullFinal, sessionInterim].filter(Boolean).join(sep).trim();

      this.onResult({
        fullTranscript,
        fullFinal: fullFinal.trim(),
        segmentFinal,
        segmentInterim,
        isSpeakingInterim: Boolean(segmentInterim),
      });
    };

    rec.onerror = (event) => {
      const code = event?.error || 'unknown';
      const message = ERROR_MESSAGES[code] || `Lỗi nhận diện giọng nói (${code}).`;

      if (FATAL_ERRORS.has(code)) {
        this.shouldListen = false;
        this.isActive = false;
        this._clearRestartTimer();
        this.onError({ code, fatal: true, message });
        this.onStateChange('error');
        return;
      }

      // Các lỗi không nghiêm trọng (no-speech, aborted) sẽ được tự khởi động lại ở onend
      if (code === 'no-speech') {
        this.onNotice(message);
      } else if (code === 'network') {
        this.onError({ code, fatal: false, message });
      }
    };

    rec.onend = () => {
      this.isActive = false;
      this._commitCurrentSession();
      this.currentSessionInterim = '';
      if (this.shouldListen) {
        this._scheduleRestart(180);
      } else {
        this.onStateChange('idle');
      }
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch {
      this._scheduleRestart(250);
    }
  }
}
