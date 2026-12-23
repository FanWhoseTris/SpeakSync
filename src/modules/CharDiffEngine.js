import { normalizeForCompare, isChinese } from './Tokenizer.js';

/**
 * Xây dựng bảng quy hoạch động LCS cho 2 chuỗi ký tự.
 */
function buildLCSTable(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (a[i - 1] === b[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = dp[i - 1][j] >= dp[i][j - 1] ? dp[i - 1][j] : dp[i][j - 1];
      }
    }
  }
  return dp;
}

/**
 * Tính độ dài tiền tố khớp chung giữa 2 mảng ký tự đã chuẩn hóa.
 */
function commonPrefixLength(a, b) {
  let len = 0;
  while (len < a.length && len < b.length && a[len] === b[len]) {
    len++;
  }
  return len;
}

/**
 * So khớp tiền tố trước (nhanh, trực quan cho trường hợp "stopped" vs "stop"),
 * kết hợp LCS cho phần còn lại để đảm bảo mỗi ký tự khớp đều tô xanh lá và
 * phần thiếu/sai tô đỏ ngay trong cùng một từ.
 *
 * Trả về:
 * - segments: [{ text, status: 'match' | 'missing' | 'wrong' }]
 * - extraChars: string (ký tự thừa người đọc phát âm thêm nếu có)
 * - similarity: số thực [0..1] (matchedCount / maxLen)
 * - coverage: số thực [0..1] (matchedCount / expectedLen)
 * - prefixLen: số ký tự đầu tiên khớp liên tiếp
 * - expectedLen: số ký tự mẫu đã chuẩn hóa
 * - isExact: boolean
 * - matchedCount: số ký tự mẫu đã khớp
 * - spoken: chuỗi đã chuẩn hóa mà STT nghe được
 */
export function diffChars(expectedWord, spokenWord, lang = 'en-US') {
  const displayChars = Array.from(String(expectedWord || '').normalize('NFC'));
  const expNorm = Array.from(normalizeForCompare(expectedWord, lang));
  const spkNorm = Array.from(normalizeForCompare(spokenWord, lang));

  if (expNorm.length === 0) {
    return {
      segments: [],
      extraChars: spkNorm.join(''),
      similarity: spkNorm.length === 0 ? 1 : 0,
      coverage: spkNorm.length === 0 ? 1 : 0,
      prefixLen: 0,
      expectedLen: 0,
      isExact: spkNorm.length === 0,
      matchedCount: 0,
      spoken: spkNorm.join(''),
    };
  }

  if (spkNorm.length === 0) {
    return {
      segments: [{ text: displayChars.join(''), status: 'missing' }],
      extraChars: '',
      similarity: 0,
      coverage: 0,
      prefixLen: 0,
      expectedLen: expNorm.length,
      isExact: false,
      matchedCount: 0,
      spoken: '',
    };
  }

  // Kiểm tra khớp tuyệt đối nhanh
  if (expNorm.length === spkNorm.length && expNorm.every((c, idx) => c === spkNorm[idx])) {
    return {
      segments: [{ text: displayChars.join(''), status: 'match' }],
      extraChars: '',
      similarity: 1,
      coverage: 1,
      prefixLen: expNorm.length,
      expectedLen: expNorm.length,
      isExact: true,
      matchedCount: expNorm.length,
      spoken: spkNorm.join(''),
    };
  }

  // 1. Lấy các ký tự gốc không phải dấu câu để ánh xạ 1-1 với expNorm
  const expCaseChars = displayChars.filter((c) => normalizeForCompare(c, lang).length > 0);
  const alignedDisplay = expCaseChars.length === expNorm.length ? expCaseChars : expNorm;

  // 2. Tách tiền tố khớp chung để ưu tiên hiển thị mượt ("stopped" vs "stop")
  const prefixLen = commonPrefixLength(expNorm, spkNorm);

  // 3. Chạy LCS trên phần đuôi còn lại
  const expRest = expNorm.slice(prefixLen);
  const spkRest = spkNorm.slice(prefixLen);
  const dp = buildLCSTable(expRest, spkRest);

  const expMatched = new Array(expRest.length).fill(false);
  const spkMatched = new Array(spkRest.length).fill(false);

  let i = expRest.length;
  let j = spkRest.length;
  while (i > 0 && j > 0) {
    if (expRest[i - 1] === spkRest[j - 1]) {
      expMatched[i - 1] = true;
      spkMatched[j - 1] = true;
      i--;
      j--;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      i--;
    } else {
      j--;
    }
  }

  // 4. Gom thành các segment liên tiếp để render HTML gọn nhẹ
  const rawStatuses = [];
  for (let p = 0; p < prefixLen; p++) {
    rawStatuses.push({ char: alignedDisplay[p], status: 'match' });
  }

  let matchedCount = prefixLen;
  for (let k = 0; k < expRest.length; k++) {
    if (expMatched[k]) {
      matchedCount++;
      rawStatuses.push({ char: alignedDisplay[prefixLen + k], status: 'match' });
    } else {
      const hasSpoken = spkRest.length > 0;
      rawStatuses.push({ char: alignedDisplay[prefixLen + k], status: hasSpoken ? 'wrong' : 'missing' });
    }
  }

  const segments = [];
  for (const item of rawStatuses) {
    const last = segments[segments.length - 1];
    if (last && last.status === item.status) {
      last.text += item.char;
    } else {
      segments.push({ text: item.char, status: item.status });
    }
  }

  const extraChars = spkRest.filter((_, idx) => !spkMatched[idx]).join('');
  const maxLen = Math.max(expNorm.length, spkNorm.length);
  const similarity = maxLen > 0 ? matchedCount / maxLen : 0;
  const coverage = expNorm.length > 0 ? matchedCount / expNorm.length : 0;

  return {
    segments,
    extraChars,
    similarity,
    coverage,
    prefixLen,
    expectedLen: expNorm.length,
    isExact: false,
    matchedCount,
    spoken: spkNorm.join(''),
  };
}

/**
 * Độ tương đồng nhanh giữa 2 token chuẩn hóa.
 */
export function tokenSimilarity(expectedNorm, spokenNorm, lang = 'en-US') {
  if (!expectedNorm || !spokenNorm) return 0;
  if (expectedNorm === spokenNorm) return 1;
  if (isChinese(lang)) return 0;
  const { similarity } = diffChars(expectedNorm, spokenNorm, lang);
  return similarity;
}

/**
 * Kiểm tra xem 1 kết quả diff không chính xác có đủ điều kiện "khớp một phần / thiếu đuôi"
 * để cho phép tự động đi tiếp (partial) hay không.
 *
 * Quy tắc nghiêm ngặt:
 * - Tiếng Trung (1 chữ Hán/token): bắt buộc khớp chính xác, không cho qua partial.
 * - Từ rất ngắn (<= 2 ký tự, VD "má", "at", "in"): bắt buộc khớp chính xác để tránh sai thanh điệu/từ ngắn.
 * - Từ >= 3 ký tự: cho qua nếu phần đầu khớp >= 3 ký tự (VD: "stopped" vs "stop", "walked" vs "walk")
 *   HOẶC tỷ lệ khớp >= 50% từ mẫu VÀ similarity tổng thể >= 0.5 (tránh từ dài không liên quan lọt qua).
 */
export function isAcceptedPartialMatch(diff, lang = 'en-US') {
  if (!diff || diff.isExact) return false;
  if (isChinese(lang)) return false;
  if (diff.expectedLen <= 2) return false;

  const strongPrefix = diff.prefixLen >= 3 && diff.similarity >= 0.4;
  const strongRatio = diff.coverage >= 0.5 && diff.similarity >= 0.5;
  return strongPrefix || strongRatio;
}

/**
 * Tính trạng thái tổng thể của 1 từ dựa trên kết quả diff.
 */
export function classifyDiff(diff, lang = 'en-US') {
  if (diff.isExact) return 'correct';
  if (isAcceptedPartialMatch(diff, lang)) return 'partial';
  return 'wrong';
}

/**
 * Thuật toán Strict Matching căn chỉnh danh sách từ STT (spokenTokens)
 * với đoạn mẫu (expectedTokens) bắt đầu từ startIndex.
 *
 * Quy tắc:
 * - CHỈ tự động tiến con trỏ (cursor++) khi:
 *   1. Khớp chính xác hoàn toàn -> 'correct' (xanh lá).
 *   2. Hoặc từ STT ghép đôi khớp chính xác (VD: "stop" + "ped" === "stopped").
 *   3. Hoặc khớp một phần / thiếu đuôi đủ lớn (isAcceptedPartialMatch):
 *      - Nếu là từ interim cuối cùng: hiển thị diff (xanh/đỏ) tại con trỏ, CHƯA tiến con trỏ
 *        để người dùng có cơ hội phát âm đủ âm đuôi.
 *      - Nếu là final (hoặc đã có từ khác theo sau): chốt 'partial' và tiến con trỏ.
 * - KHÔNG cho qua (giữ nguyên cursor, KHÔNG đánh đỏ các từ sau hay từ hiện tại) khi nói
 *   từ hoàn toàn không liên quan (VD mẫu "Yesterday" nhưng nói "hello"):
 *   - Bỏ qua từ không khớp, ghi lại cảnh báo `mismatch` mới nhất để hiện cạnh Transcript.
 *   - Tiếp tục quét các từ phía sau trong `spokenTokens` để nếu người dùng đọc dư "hello" rồi
 *     mới đọc đúng "Yesterday" thì vẫn mở khóa được và đi tiếp!
 */
export function alignSpokenStream({
  expectedTokens,
  spokenTokens,
  startIndex,
  finalCount,
  lang = 'en-US',
}) {
  const updates = {};
  let cursor = startIndex;
  let sIdx = 0;
  let lastMismatch = null;
  const totalExpected = expectedTokens.length;

  while (sIdx < spokenTokens.length && cursor < totalExpected) {
    const spoken = spokenTokens[sIdx];
    const isFinalToken = sIdx < finalCount;
    const isLastInterim = !isFinalToken && sIdx === spokenTokens.length - 1;
    const target = expectedTokens[cursor];
    const diff = diffChars(target.word, spoken, lang);

    // 1. Khớp chính xác hoàn toàn tại con trỏ hiện tại
    if (diff.isExact) {
      updates[cursor] = {
        status: 'correct',
        diff,
        spoken,
        isInterim: false,
      };
      lastMismatch = null;
      cursor++;
      sIdx++;
      continue;
    }

    // 2. Xử lý từ bị STT tách đôi (VD tiếng Anh: "stop" + "ped" vs "stopped")
    if (!isChinese(lang) && sIdx + 1 < spokenTokens.length) {
      const mergedSpoken = spoken + spokenTokens[sIdx + 1];
      const mergedDiff = diffChars(target.word, mergedSpoken, lang);
      if (mergedDiff.isExact) {
        updates[cursor] = {
          status: 'correct',
          diff: mergedDiff,
          spoken: `${spoken} ${spokenTokens[sIdx + 1]}`,
          isInterim: false,
        };
        lastMismatch = null;
        cursor++;
        sIdx += 2;
        continue;
      }
    }

    // 3. Khớp một phần / thiếu đuôi đủ lớn (VD: "stopped" vs "stop")
    if (isAcceptedPartialMatch(diff, lang)) {
      lastMismatch = null;
      if (isLastInterim) {
        // Đang đọc dở từ hiện tại: hiển thị diff xanh/đỏ trực tiếp, chưa nhảy sang từ kế
        updates[cursor] = {
          status: 'partial',
          diff,
          spoken,
          isInterim: true,
        };
        sIdx++;
        break;
      }

      // Đã chốt final (hoặc đã có từ kế tiếp): cho qua với trạng thái partial (xanh + đỏ)
      updates[cursor] = {
        status: 'partial',
        diff,
        spoken,
        isInterim: !isFinalToken,
      };
      cursor++;
      sIdx++;
      continue;
    }

    // 4. Từ không liên quan / chưa khớp: KHÔNG cho qua, KHÔNG tô đỏ từ hiện tại hay các từ sau.
    // Ghi nhận cảnh báo và tiếp tục quét để nếu phía sau có từ khớp đúng thì mở khóa ngay.
    lastMismatch = {
      heard: spoken,
      expected: target.word,
      index: cursor,
      isInterim: !isFinalToken,
      message: `Nghe được "${spoken}" — chưa khớp "${target.word}", hãy đọc lại hoặc bấm Bỏ qua`,
    };
    sIdx++;
  }

  return {
    updates,
    nextCursor: cursor,
    mismatch: lastMismatch,
  };
}

export const CharDiffEngine = {
  diffChars,
  tokenSimilarity,
  isAcceptedPartialMatch,
  classifyDiff,
  alignSpokenStream,
};
