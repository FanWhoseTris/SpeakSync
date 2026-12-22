import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Crosshair, ExternalLink, Image as ImageIcon, Loader2, Volume2, X } from 'lucide-react';
import { DictionaryService } from '../modules/DictionaryService.js';
import { isChinese } from '../modules/Tokenizer.js';

export function DictionaryPopover({
  target,
  lang,
  onClose,
  onSpeakWord,
  onJumpToToken,
}) {
  const [result, setResult] = useState(null);
  const [copiedKey, setCopiedKey] = useState('');
  const copyTimerRef = useRef(null);

  const token = target?.token;
  const word = token?.word || '';
  const pinyinText = token?.pinyin || '';
  const lookupKey = word ? `${lang}:${word}:${pinyinText}` : '';
  const isCopied = Boolean(lookupKey) && copiedKey === lookupKey;

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyWord = async () => {
    if (!word) return;
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(word);
        ok = true;
      }
    } catch {
      ok = false;
    }

    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = word;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        ok = true;
      } catch {
        ok = false;
      }
    }

    if (ok) {
      setCopiedKey(lookupKey);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        setCopiedKey((prev) => (prev === lookupKey ? '' : prev));
      }, 1500);
    }
  };

  useEffect(() => {
    if (!word) return;
    let active = true;

    DictionaryService.lookupWord(word, lang, { pinyin: pinyinText }).then((res) => {
      if (active) {
        setResult({ key: lookupKey, data: res });
      }
    });

    return () => {
      active = false;
    };
  }, [lookupKey, word, lang, pinyinText]);

  const loading = Boolean(lookupKey) && result?.key !== lookupKey;
  const data = result?.key === lookupKey ? result.data : null;

  // Đóng khi nhấn Esc
  useEffect(() => {
    if (!token) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [token, onClose]);

  if (!token) return null;

  // Tính toán vị trí popover thông minh để không bị tràn khỏi khung nhìn
  const rect = target.rect;
  const popWidth = Math.min(410, window.innerWidth - 24);
  const maxPopHeight = Math.min(460, window.innerHeight - 24);
  let left = window.innerWidth / 2 - popWidth / 2;
  let top = Math.max(12, window.innerHeight / 2 - maxPopHeight / 2);
  let dynamicMaxHeight = maxPopHeight;

  if (rect) {
    left = Math.min(
      Math.max(12, rect.left + rect.width / 2 - popWidth / 2),
      window.innerWidth - popWidth - 12
    );
    const spaceBelow = window.innerHeight - rect.bottom - 18;
    const spaceAbove = rect.top - 18;

    if (spaceBelow >= 280 || spaceBelow >= spaceAbove) {
      top = rect.bottom + 8;
      dynamicMaxHeight = Math.max(200, Math.min(460, spaceBelow));
    } else {
      dynamicMaxHeight = Math.max(200, Math.min(460, spaceAbove));
      top = Math.max(12, rect.top - dynamicMaxHeight - 8);
    }
  }

  const zh = isChinese(lang);
  const links = data?.links || DictionaryService.buildExternalLinks(token.word, lang);

  return (
    <>
      <div className="dict-backdrop" onClick={onClose} aria-hidden="true" />
      <aside
        className="dict-popover"
        style={{ left, top, width: popWidth, maxHeight: dynamicMaxHeight }}
        role="dialog"
        aria-label={`Tra nghĩa từ ${token.word}`}
      >
        <div className="dict-header">
          <div>
            <h3 className={`dict-word ${zh ? 'zh' : ''}`}>{token.word}</h3>
            {(data?.phonetic || token.pinyin) && (
              <div className="dict-ipa">{data?.phonetic || token.pinyin}</div>
            )}
          </div>
          <button
            type="button"
            className="banner-close"
            onClick={onClose}
            aria-label="Đóng cửa sổ tra nghĩa"
          >
            <X size={18} />
          </button>
        </div>

        <div className="dict-jump-row">
          <button
            type="button"
            className="btn dict-action-btn"
            onClick={() => onSpeakWord(token.word)}
          >
            <Volume2 size={14} color="var(--color-accent)" />
            Nghe phát âm
          </button>
          <button
            type="button"
            className="btn dict-action-btn"
            onClick={() => {
              onJumpToToken(target.index);
              onClose();
            }}
            title="Chuyển con trỏ đọc tới từ này"
          >
            <Crosshair size={14} />
            Đọc từ đây
          </button>
          <button
            type="button"
            className={`btn dict-action-btn ${isCopied ? 'btn-copied' : ''}`}
            onClick={handleCopyWord}
            title="Sao chép từ vựng vào clipboard (dán nhanh vào Anki)"
          >
            {isCopied ? (
              <>
                <Check size={14} />
                Đã copy
              </>
            ) : (
              <>
                <Copy size={14} />
                Copy
              </>
            )}
          </button>
        </div>

        {loading && (
          <div className="dict-loading">
            <Loader2 size={16} className="spin" />
            <span>Đang tra nghĩa...</span>
          </div>
        )}

        {!loading && data?.quickMeaning && (
          <div className="dict-quick-vi">
            <div className="dict-quick-label">
              {data.quickMeaningLabel || 'Nghĩa tiếng Việt (gợi ý)'}
            </div>
            <div>{data.quickMeaning}</div>
          </div>
        )}

        {!loading && data?.meanings?.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {data.meanings.map((m, idx) => (
              <div key={idx} className="dict-meaning-block">
                <div className="dict-pos">{m.partOfSpeech}</div>
                {m.definitions.map((d, dIdx) => (
                  <div key={dIdx} className="dict-def-item">
                    <div>{d.definition}</div>
                    {d.example && <div className="dict-example">“{d.example}”</div>}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}

        {!loading && data?.error && !data?.meanings?.length && (
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            {data.error}
          </p>
        )}

        <div className="dict-links">
          {links.map((link) => (
            <a
              key={link.label}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="dict-link"
            >
              {link.kind === 'image' && <ImageIcon size={12} color="var(--color-accent)" />}
              <span>{link.label}</span>
              <ExternalLink size={12} />
            </a>
          ))}
        </div>
      </aside>
    </>
  );
}
