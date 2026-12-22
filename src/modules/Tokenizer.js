import { pinyin } from 'pinyin-pro';

/**
 * Chuẩn hóa chuỗi để so sánh (NFC, chữ thường, bỏ dấu câu dư thừa).
 * Giữ nguyên dấu tiếng Việt và chữ Hán.
 */
export function normalizeForCompare(text, lang = 'en-US') {
  if (!text) return '';
  let s = String(text).normalize('NFC').toLowerCase().trim();
  // Chuẩn hóa nháy đơn cong -> thẳng
  s = s.replace(/[\u2018\u2019\u02BC]/g, "'");
  if (isChinese(lang)) {
    // Chỉ giữ chữ Hán, chữ cái Latin và số
    return s.replace(/[^\p{Script=Han}\p{L}\p{N}]/gu, '');
  }
  // Giữ chữ cái Unicode (bao gồm tiếng Việt có dấu), số, và dấu nháy đơn bên trong từ
  s = s.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  s = s.replace(/[^\p{L}\p{N}']/gu, '');
  return s;
}

export function isChinese(lang) {
  return typeof lang === 'string' && lang.toLowerCase().startsWith('zh');
}

export function isVietnamese(lang) {
  return typeof lang === 'string' && lang.toLowerCase().startsWith('vi');
}

export function isEnglish(lang) {
  return typeof lang === 'string' && lang.toLowerCase().startsWith('en');
}

/**
 * Kiểm tra 1 ký tự có phải chữ Hán không.
 */
export function isHanChar(ch) {
  return /\p{Script=Han}/u.test(ch);
}

/**
 * Tách văn bản tiếng Trung theo từng chữ Hán (character-level),
 * đồng thời giữ dấu câu hiển thị và nhóm từ Latin/số nếu xen kẽ.
 * Sử dụng pinyin-pro theo ngữ cảnh cả đoạn để xử lý đúng từ đa âm (多音字).
 */
function tokenizeChinese(text) {
  const normalizedText = String(text).normalize('NFC').replace(/\r\n/g, '\n');
  const tokens = [];

  // Tạo mảng pinyin theo từng ký tự Han trong toàn bộ đoạn văn để xử lý đúng từ đa âm (多音字)
  const hanPinyinQueue = [];
  try {
    const hanChars = normalizedText.match(/\p{Script=Han}/gu) || [];
    const hanOnly = hanChars.join('');
    if (hanOnly) {
      const arr = pinyin(hanOnly, { type: 'array', toneType: 'symbol' });
      for (let i = 0; i < arr.length; i++) {
        hanPinyinQueue.push(arr[i]);
      }
    }
  } catch {
    // ignore fallback error
  }

  let hanIdx = 0;
  let pendingLeading = '';
  let i = 0;

  while (i < normalizedText.length) {
    const ch = normalizedText[i];

    // Xử lý xuống dòng
    if (ch === '\n') {
      if (tokens.length > 0) {
        tokens[tokens.length - 1].lineBreakAfter = true;
      }
      i++;
      continue;
    }

    // Khoảng trắng
    if (/\s/.test(ch)) {
      if (tokens.length > 0) {
        tokens[tokens.length - 1].spaceAfter = true;
      }
      i++;
      continue;
    }

    // Chữ Hán: mỗi chữ là 1 token
    if (isHanChar(ch)) {
      const py = hanPinyinQueue[hanIdx] || '';
      hanIdx++;
      tokens.push({
        index: tokens.length,
        raw: ch,
        word: ch,
        normalized: ch,
        leadingPunct: pendingLeading,
        trailingPunct: '',
        pinyin: py,
        spaceAfter: false,
        lineBreakAfter: false,
        isHan: true,
      });
      pendingLeading = '';
      i++;
      continue;
    }

    // Từ Latin hoặc số xen kẽ trong câu tiếng Trung
    if (/[\p{L}\p{N}]/u.test(ch)) {
      let j = i;
      while (j < normalizedText.length && /[\p{L}\p{N}']/u.test(normalizedText[j]) && !isHanChar(normalizedText[j])) {
        j++;
      }
      const chunk = normalizedText.slice(i, j);
      const norm = normalizeForCompare(chunk, 'en-US');
      if (norm) {
        tokens.push({
          index: tokens.length,
          raw: chunk,
          word: chunk,
          normalized: norm,
          leadingPunct: pendingLeading,
          trailingPunct: '',
          pinyin: '',
          spaceAfter: false,
          lineBreakAfter: false,
          isHan: false,
        });
        pendingLeading = '';
      } else {
        if (tokens.length > 0) tokens[tokens.length - 1].trailingPunct += chunk;
        else pendingLeading += chunk;
      }
      i = j;
      continue;
    }

    // Dấu câu: gắn vào sau token trước (nếu là dấu mở ngoặc/nháy thì gắn trước token sau)
    const isOpeningPunct = /^[“‘（《「『【[({]/.test(ch);
    if (isOpeningPunct || tokens.length === 0) {
      pendingLeading += ch;
    } else {
      tokens[tokens.length - 1].trailingPunct += ch;
    }
    i++;
  }

  // Nếu còn dấu câu mở lẻ loi ở cuối văn bản
  if (pendingLeading && tokens.length > 0) {
    tokens[tokens.length - 1].trailingPunct += pendingLeading;
  }

  return tokens;
}

/**
 * Tách văn bản tiếng Anh & tiếng Việt theo từng từ.
 * Giữ hiển thị dấu câu, bỏ qua dấu câu khi so sánh.
 */
function tokenizeWords(text, lang) {
  const normalizedText = String(text).normalize('NFC').replace(/\r\n/g, '\n');
  const tokens = [];
  let pendingLeading = '';

  // Tách theo dòng để giữ ngắt đoạn chính xác
  const lines = normalizedText.split('\n');

  lines.forEach((line, lineIdx) => {
    // Tách cụm theo khoảng trắng và dấu gạch nối/gạch ngang dài
    const rawChunks = line.split(/\s+/).filter(Boolean);

    rawChunks.forEach((chunk) => {
      // Tách dấu gạch ngang dài (— / –) và gạch nối giữa 2 từ (well-known -> well-, known)
      const subParts = chunk.split(/(?<=\p{L}|\p{N})[-–—]+(?=\p{L}|\p{N})/gu);
      const hasHyphenSplit = subParts.length > 1;
      const seps = hasHyphenSplit
        ? chunk.match(/(?<=\p{L}|\p{N})[-–—]+(?=\p{L}|\p{N})/gu) || []
        : [];

      subParts.forEach((part, partIdx) => {
        const cleanPart = part.replace(/[\u2018\u2019\u02BC]/g, "'");
        const match = cleanPart.match(/^([^\p{L}\p{N}]*)([\p{L}\p{N}]+(?:['-][\p{L}\p{N}]+)*)([^\p{L}\p{N}]*)$/u);

        if (!match) {
          // Cụm chỉ có dấu câu
          if (tokens.length > 0 && !/^[“‘"'([{]/.test(cleanPart)) {
            tokens[tokens.length - 1].trailingPunct += cleanPart;
          } else {
            pendingLeading += cleanPart;
          }
          return;
        }

        const leading = match[1] || '';
        const coreWord = match[2] || '';
        const trailing = (match[3] || '') + (hasHyphenSplit && partIdx < seps.length ? seps[partIdx] : '');

        // Lấy lại case và dấu nháy gốc của coreWord từ part
        const origStart = leading.length;
        const origWord = part.slice(origStart, origStart + coreWord.length);
        const norm = normalizeForCompare(coreWord, lang);

        if (!norm) {
          if (tokens.length > 0) tokens[tokens.length - 1].trailingPunct += part;
          else pendingLeading += part;
          return;
        }

        const isLastInChunk = partIdx === subParts.length - 1;
        tokens.push({
          index: tokens.length,
          raw: part,
          word: origWord || coreWord,
          normalized: norm,
          leadingPunct: pendingLeading + leading,
          trailingPunct: trailing,
          pinyin: '',
          spaceAfter: isLastInChunk,
          lineBreakAfter: false,
          isHan: false,
        });
        pendingLeading = '';
      });
    });

    if (lineIdx < lines.length - 1 && tokens.length > 0) {
      tokens[tokens.length - 1].lineBreakAfter = true;
      tokens[tokens.length - 1].spaceAfter = false;
    }
  });

  if (pendingLeading && tokens.length > 0) {
    tokens[tokens.length - 1].trailingPunct += pendingLeading;
  }

  return tokens;
}

/**
 * Tách văn bản mẫu thành danh sách token phù hợp với ngôn ngữ.
 */
export function tokenizeText(text, lang = 'en-US') {
  if (!text || !String(text).trim()) return [];
  if (isChinese(lang)) {
    return tokenizeChinese(text);
  }
  return tokenizeWords(text, lang);
}

/**
 * Tách chuỗi transcript STT thành danh sách token so khớp.
 */
export function tokenizeTranscript(text, lang = 'en-US') {
  if (!text || !String(text).trim()) return [];
  const normalizedText = String(text).normalize('NFC').replace(/[\u2018\u2019\u02BC]/g, "'");

  if (isChinese(lang)) {
    const out = [];
    let i = 0;
    while (i < normalizedText.length) {
      const ch = normalizedText[i];
      if (isHanChar(ch)) {
        out.push(ch);
        i++;
      } else if (/[\p{L}\p{N}]/u.test(ch)) {
        let j = i;
        while (j < normalizedText.length && /[\p{L}\p{N}']/u.test(normalizedText[j]) && !isHanChar(normalizedText[j])) {
          j++;
        }
        const norm = normalizeForCompare(normalizedText.slice(i, j), 'en-US');
        if (norm) out.push(norm);
        i = j;
      } else {
        i++;
      }
    }
    return out;
  }

  // Tiếng Anh & tiếng Việt
  return normalizedText
    .split(/[\s\-–—]+/)
    .map((part) => normalizeForCompare(part, lang))
    .filter(Boolean);
}

/**
 * Tạo danh sách token từ mảng các từ cần luyện lại (Retry Wrong mode).
 */
export function buildRetryTokens(failedTokens, lang = 'en-US') {
  const unique = [];
  const seen = new Set();

  for (const t of failedTokens) {
    const key = t.normalized;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push({
      index: unique.length,
      raw: t.word,
      word: t.word,
      normalized: t.normalized,
      leadingPunct: '',
      trailingPunct: '',
      pinyin: t.pinyin || (isChinese(lang) && isHanChar(t.word) ? pinyin(t.word, { toneType: 'symbol' }) : ''),
      spaceAfter: !isChinese(lang),
      lineBreakAfter: false,
      isHan: Boolean(t.isHan),
    });
  }

  return unique;
}

/**
 * Tách danh sách token thành các đoạn/câu ngắn theo xuống dòng hoặc dấu kết câu
 * (. ! ? 。 ！ ？). Mỗi chunk lưu chỉ số gốc [startIndex, endIndex] (inclusive)
 * để dùng chung tokenStates và currentIndex trên toàn bài.
 */
export function splitTokensIntoChunks(tokens) {
  if (!Array.isArray(tokens) || tokens.length === 0) return [];

  const chunks = [];
  let start = 0;

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const hasSentenceEnd = /[.!?。！？]/.test(t.trailingPunct || '');
    const isBreak = Boolean(t.lineBreakAfter) || hasSentenceEnd;
    const isLast = i === tokens.length - 1;

    if (isBreak || isLast) {
      chunks.push({
        id: chunks.length,
        startIndex: start,
        endIndex: i,
        count: i - start + 1,
      });
      start = i + 1;
    }
  }

  return chunks;
}

/**
 * Tìm index của chunk chứa tokenIndex.
 */
export function findChunkIndexForToken(chunks, tokenIndex) {
  if (!Array.isArray(chunks) || chunks.length === 0) return 0;
  for (let i = 0; i < chunks.length; i++) {
    if (tokenIndex >= chunks[i].startIndex && tokenIndex <= chunks[i].endIndex) {
      return i;
    }
  }
  return tokenIndex < chunks[0].startIndex ? 0 : chunks.length - 1;
}

/**
 * Khôi phục văn bản tự nhiên của 1 đoạn chunk để phát âm TTS.
 */
export function reconstructChunkText(tokens, chunk, lang = 'en-US') {
  if (!chunk || !Array.isArray(tokens)) return '';
  const zh = isChinese(lang);
  let out = '';
  for (let i = chunk.startIndex; i <= chunk.endIndex && i < tokens.length; i++) {
    const t = tokens[i];
    out += `${t.leadingPunct || ''}${t.word}${t.trailingPunct || ''}`;
    if (t.lineBreakAfter) out += '\n';
    else if (t.spaceAfter && !zh) out += ' ';
  }
  return out.trim();
}

export const Tokenizer = {
  tokenizeText,
  tokenizeTranscript,
  normalizeForCompare,
  buildRetryTokens,
  splitTokensIntoChunks,
  findChunkIndexForToken,
  reconstructChunkText,
  isChinese,
  isVietnamese,
  isEnglish,
  isHanChar,
};
