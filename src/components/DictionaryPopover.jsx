import React, { useEffect, useState } from 'react';
import { Crosshair, ExternalLink, Loader2, Volume2, X } from 'lucide-react';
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

  const token = target?.token;
  const word = token?.word || '';
  const pinyinText = token?.pinyin || '';
  const lookupKey = word ? `${lang}:${word}:${pinyinText}` : '';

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

  // Tính toán vị trí popover thông minh để không bị tràn màn hình
  const rect = target.rect;
  const popWidth = Math.min(360, window.innerWidth - 24);
  const popHeightGuess = 340;
  let left = window.innerWidth / 2 - popWidth / 2;
  let top = Math.max(20, window.innerHeight / 2 - popHeightGuess / 2);

  if (rect) {
    left = Math.min(
      Math.max(12, rect.left + rect.width / 2 - popWidth / 2),
      window.innerWidth - popWidth - 12
    );
    const spaceBelow = window.innerHeight - rect.bottom - 14;
    if (spaceBelow >= 260) {
      top = rect.bottom + 10;
    } else {
      top = Math.max(12, rect.top - Math.min(popHeightGuess, rect.top - 14));
    }
  }

  const zh = isChinese(lang);
  const links = data?.links || DictionaryService.buildExternalLinks(token.word, lang);

  return (
    <>
      <div className="dict-backdrop" onClick={onClose} aria-hidden="true" />
      <aside
        className="dict-popover"
        style={{ left, top }}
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
            className="btn"
            style={{ flex: 1, padding: '7px 10px', fontSize: '0.82rem' }}
            onClick={() => onSpeakWord(token.word)}
          >
            <Volume2 size={15} color="var(--color-accent)" />
            Nghe phát âm
          </button>
          <button
            type="button"
            className="btn"
            style={{ padding: '7px 10px', fontSize: '0.82rem' }}
            onClick={() => {
              onJumpToToken(target.index);
              onClose();
            }}
            title="Chuyển con trỏ đọc tới từ này"
          >
            <Crosshair size={15} />
            Đọc từ đây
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
              <span>{link.label}</span>
              <ExternalLink size={12} />
            </a>
          ))}
        </div>
      </aside>
    </>
  );
}
