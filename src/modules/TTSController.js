/**
 * Controller bọc Web Speech Synthesis (speechSynthesis) miễn phí của trình duyệt.
 * Tự động chọn giọng đọc phù hợp nhất cho en-US, en-GB, zh-CN, vi-VN.
 */

class TTSService {
  constructor() {
    this.voices = [];
    this.currentUtterance = null;
    this._onVoicesReady = null;
    this._loadVoices();
  }

  isSupported() {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  _loadVoices() {
    if (!this.isSupported()) return;
    const update = () => {
      this.voices = window.speechSynthesis.getVoices() || [];
    };
    update();
    if (typeof window.speechSynthesis.onvoiceschanged !== 'undefined') {
      window.speechSynthesis.onvoiceschanged = update;
    }
  }

  getBestVoice(lang) {
    if (!this.voices.length && this.isSupported()) {
      this.voices = window.speechSynthesis.getVoices() || [];
    }
    const target = String(lang || 'en-US').toLowerCase();
    const prefix = target.split('-')[0];

    const exact = this.voices.filter((v) => v.lang.toLowerCase() === target);
    const sameLang = this.voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
    const pool = exact.length > 0 ? exact : sameLang;

    if (!pool.length) return null;

    // Ưu tiên giọng Google / Microsoft Natural / Apple Enhanced nếu có
    const preferred = pool.find((v) => /natural|neural|google|enhanced|premium/i.test(v.name));
    return preferred || pool[0];
  }

  stop() {
    if (!this.isSupported()) return;
    this.currentUtterance = null;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }

  speak(text, lang = 'en-US', { rate = 1.0, onStart, onEnd, onError } = {}) {
    if (!this.isSupported() || !text || !String(text).trim()) {
      onError?.('Trình duyệt không hỗ trợ đọc mẫu (Speech Synthesis).');
      return false;
    }

    this.stop();

    const utterance = new SpeechSynthesisUtterance(String(text).trim());
    utterance.lang = lang;
    utterance.rate = Math.max(0.5, Math.min(2.0, Number(rate) || 1.0));
    utterance.pitch = 1.0;

    const voice = this.getBestVoice(lang);
    if (voice) {
      utterance.voice = voice;
    }

    utterance.onstart = () => {
      onStart?.();
    };

    utterance.onend = () => {
      if (this.currentUtterance === utterance) {
        this.currentUtterance = null;
      }
      onEnd?.();
    };

    utterance.onerror = (event) => {
      if (this.currentUtterance === utterance) {
        this.currentUtterance = null;
      }
      // Bỏ qua lỗi 'canceled' / 'interrupted' khi người dùng chủ động dừng/chuyển từ
      if (event?.error === 'canceled' || event?.error === 'interrupted') {
        onEnd?.();
        return;
      }
      onError?.('Không thể phát âm đoạn văn bản này.');
    };

    this.currentUtterance = utterance;
    try {
      window.speechSynthesis.speak(utterance);
      return true;
    } catch {
      onError?.('Không thể khởi tạo âm thanh TTS.');
      return false;
    }
  }
}

export const TTSController = new TTSService();
