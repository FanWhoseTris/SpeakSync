import { normalizeForCompare, isChinese, isVietnamese, isEnglish } from './Tokenizer.js';

const cache = new Map();

/**
 * Tạo liên kết tra cứu ngoài (fallback luôn hoạt động kể cả khi API lỗi/offline).
 */
export function buildExternalLinks(word, lang = 'en-US') {
  const rawWord = String(word || '').trim();
  const clean = encodeURIComponent(rawWord);
  const imageLink = {
    label: 'Hình ảnh',
    url: `https://www.google.com/search?tbm=isch&q=${clean}`,
    kind: 'image',
  };

  if (isEnglish(lang)) {
    return [
      {
        label: 'Google Dịch',
        url: `https://translate.google.com/?sl=en&tl=vi&text=${clean}&op=translate`,
      },
      {
        label: 'Cambridge',
        url: `https://dictionary.cambridge.org/dictionary/english/${clean}`,
      },
      {
        label: 'Oxford',
        url: `https://www.oxfordlearnersdictionaries.com/definition/english/${clean.toLowerCase()}`,
      },
      imageLink,
    ];
  }

  if (isChinese(lang)) {
    return [
      {
        label: 'Hanzii (Trung–Việt)',
        url: `https://hanzii.net/search/word/${clean}?hl=vi`,
      },
      {
        label: 'Google Dịch',
        url: `https://translate.google.com/?sl=zh-CN&tl=vi&text=${clean}&op=translate`,
      },
      {
        label: 'Wiktionary',
        url: `https://vi.wiktionary.org/wiki/${clean}`,
      },
      imageLink,
    ];
  }

  return [
    {
      label: 'Google Dịch',
      url: `https://translate.google.com/?sl=vi&tl=en&text=${clean}&op=translate`,
    },
    {
      label: 'Wiktionary',
      url: `https://vi.wiktionary.org/wiki/${clean}`,
    },
    {
      label: 'VTudien',
      url: `https://vtudien.com/viet-anh/dictionary/nghia-cua-tu-${clean}`,
    },
    imageLink,
  ];
}

async function fetchWithTimeout(url, timeoutMs = 5000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Tra nghĩa tiếng Anh bằng dictionaryapi.dev (IPA, loại từ, nghĩa, câu ví dụ).
 */
async function lookupEnglish(word) {
  const cleanWord = normalizeForCompare(word, 'en-US').toLowerCase();
  if (!cleanWord) return null;

  const dictUrl = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleanWord)}`;
  const transUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(cleanWord)}&langpair=en|vi`;

  const [dictResult, transResult] = await Promise.allSettled([
    fetchWithTimeout(dictUrl, 5500).then(async (r) => (r.ok ? r.json() : null)),
    fetchWithTimeout(transUrl, 4000).then(async (r) => (r.ok ? r.json() : null)),
  ]);

  const entry = dictResult.status === 'fulfilled' && Array.isArray(dictResult.value)
    ? dictResult.value[0]
    : null;

  const quickVi =
    transResult.status === 'fulfilled' &&
    transResult.value?.responseStatus === 200 &&
    typeof transResult.value?.responseData?.translatedText === 'string'
      ? transResult.value.responseData.translatedText
      : '';

  if (!entry && !quickVi) {
    return {
      word,
      lang: 'en-US',
      phonetic: '',
      audioUrl: '',
      quickMeaning: '',
      meanings: [],
      source: 'fallback',
      error: 'Không tìm thấy dữ liệu từ điển trực tuyến cho từ này. Bạn có thể mở Google Dịch hoặc Cambridge bên dưới.',
      links: buildExternalLinks(word, 'en-US'),
    };
  }

  let phonetic = entry?.phonetic || '';
  let audioUrl = '';
  if (Array.isArray(entry?.phonetics)) {
    const withText = entry.phonetics.find((p) => p?.text);
    const withAudio = entry.phonetics.find((p) => p?.audio);
    if (!phonetic && withText) phonetic = withText.text;
    if (withAudio) audioUrl = withAudio.audio;
  }

  const meanings = [];
  if (Array.isArray(entry?.meanings)) {
    for (const m of entry.meanings.slice(0, 3)) {
      const defs = Array.isArray(m.definitions)
        ? m.definitions.slice(0, 2).map((d) => ({
            definition: d.definition || '',
            example: d.example || '',
          }))
        : [];
      if (defs.length > 0) {
        meanings.push({
          partOfSpeech: m.partOfSpeech || '',
          definitions: defs,
        });
      }
    }
  }

  return {
    word: entry?.word || word,
    lang: 'en-US',
    phonetic,
    audioUrl,
    quickMeaning: quickVi && quickVi.toLowerCase() !== cleanWord ? quickVi : '',
    meanings,
    source: entry ? 'dictionaryapi.dev' : 'mymemory',
    error: null,
    links: buildExternalLinks(word, 'en-US'),
  };
}

/**
 * Tra nhanh tiếng Trung hoặc tiếng Việt bằng MyMemory miễn phí + fallback links.
 */
async function lookupQuickTranslation(word, lang, pinyinText = '') {
  const pair = isChinese(lang) ? 'zh-CN|vi' : 'vi-VN|en';
  const targetLabel = isChinese(lang) ? 'Nghĩa tiếng Việt (gợi ý)' : 'Nghĩa tiếng Anh (gợi ý)';
  const transUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(word)}&langpair=${encodeURIComponent(pair)}`;

  let quickMeaning = '';
  let error = null;
  try {
    const res = await fetchWithTimeout(transUrl, 4500);
    if (res.ok) {
      const data = await res.json();
      if (data?.responseStatus === 200 && data?.responseData?.translatedText) {
        quickMeaning = data.responseData.translatedText;
      }
    }
  } catch {
    error = 'Chưa tải được bản dịch tự động. Bạn có thể bấm mở từ điển bên dưới.';
  }

  return {
    word,
    lang,
    phonetic: pinyinText || '',
    audioUrl: '',
    quickMeaning,
    quickMeaningLabel: targetLabel,
    meanings: [],
    source: quickMeaning ? 'mymemory' : 'fallback',
    error: quickMeaning ? null : error || 'Mở liên kết bên dưới để xem nghĩa chi tiết, ví dụ và cách dùng.',
    links: buildExternalLinks(word, lang),
  };
}

export async function lookupWord(word, lang = 'en-US', extra = {}) {
  const key = `${lang}:${String(word).trim().toLowerCase()}`;
  if (cache.has(key)) {
    return cache.get(key);
  }

  let result;
  if (isEnglish(lang)) {
    result = await lookupEnglish(word);
  } else if (isChinese(lang) || isVietnamese(lang)) {
    result = await lookupQuickTranslation(word, lang, extra.pinyin || '');
  } else {
    result = {
      word,
      lang,
      phonetic: '',
      audioUrl: '',
      quickMeaning: '',
      meanings: [],
      source: 'fallback',
      error: null,
      links: buildExternalLinks(word, lang),
    };
  }

  if (result) {
    cache.set(key, result);
  }
  return result;
}

export const DictionaryService = {
  lookupWord,
  buildExternalLinks,
};
