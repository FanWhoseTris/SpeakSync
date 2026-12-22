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
 * So khớp tiền tố trước (nhanh, trực quan cho trường hợp "stopped" vs "stop"),
 * kết hợp LCS cho phần còn lại để đảm bảo mỗi ký tự khớp đều tô xanh lá và
 * phần thiếu/sai tô đỏ ngay trong cùng một từ.
 *
 * Trả về:
 * - segments: [{ text, status: 'match' | 'missing' | 'wrong' }]
 * - extraChars: string (ký tự thừa người đọc phát âm thêm nếu có)
 * - similarity: số thực [0..1]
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
      isExact: true,
      matchedCount: expNorm.length,
      spoken: spkNorm.join(''),
    };
  }

  // 1. Lấy các ký tự gốc không phải dấu câu để ánh xạ 1-1 với expNorm
  const expCaseChars = displayChars.filter((c) => normalizeForCompare(c, lang).length > 0);
  const alignedDisplay = expCaseChars.length === expNorm.length ? expCaseChars : expNorm;

  // 2. Tách tiền tố khớp chung để ưu tiên hiển thị mượt ("stopped" vs "stop")
  let prefixLen = 0;
  while (
    prefixLen < expNorm.length &&
    prefixLen < spkNorm.length &&
    expNorm[prefixLen] === spkNorm[prefixLen]
  ) {
    prefixLen++;
  }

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
      // Nếu có ký tự nói thừa ở vị trí tương ứng, đánh dấu 'wrong'; nếu thiếu thì 'missing'
      const hasSpoken = spkRest.length > 0;
      rawStatuses.push({ char: alignedDisplay[prefixLen + k], status: hasSpoken ? 'wrong' : 'missing' });
    }
  }

  // Gom các ký tự cùng trạng thái liên tiếp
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

  return {
    segments,
    extraChars,
    similarity,
    isExact: false,
    matchedCount,
    spoken: spkNorm.join(''),
  };
}

/**
 * Độ tương đồng nhanh giữa 2 token chuẩn hóa để quyết định căn chỉnh dòng chảy STT.
 */
export function tokenSimilarity(expectedNorm, spokenNorm, lang = 'en-US') {
  if (!expectedNorm || !spokenNorm) return 0;
  if (expectedNorm === spokenNorm) return 1;
  if (isChinese(lang)) return 0; // Tiếng Trung mỗi token 1 chữ Hán: khớp đúng hoặc sai rõ ràng
  const { similarity } = diffChars(expectedNorm, spokenNorm, lang);
  return similarity;
}

/**
 * Tính trạng thái tổng thể của 1 từ dựa trên kết quả diff.
 */
export function classifyDiff(diff) {
  if (diff.isExact) return 'correct';
  if (diff.matchedCount > 0 && diff.similarity >= 0.35) return 'partial';
  return 'wrong';
}

/**
 * Thuật toán căn chỉnh danh sách từ STT (spokenTokens) với đoạn mẫu (expectedTokens)
 * bắt đầu từ startIndex.
 *
 * Nguyên tắc UX:
 * - Khớp chính xác tại con trỏ -> xanh lá, tiến con trỏ ngay.
 * - Khớp một phần (VD: "stopped" vs "stop") ->
 *   + Nếu là từ interim cuối cùng: hiển thị diff trực tiếp tại con trỏ, KHÔNG nhảy sớm
 *     để người dùng kịp đọc hết âm đuôi.
 *   + Nếu là final (hoặc người dùng đã đọc sang từ kế tiếp): chốt diff đỏ/xanh và tiến con trỏ.
 * - Nhảy cóc lookahead (1..3 từ): nếu người dùng lỡ bỏ qua 1 từ nhưng đọc đúng từ sau,
 *   tự động đánh dấu từ bị bỏ sót là đỏ (missing) và bắt kịp luồng đọc!
 */
export function alignSpokenStream({
  expectedTokens,
  spokenTokens,
  startIndex,
  finalCount,
  lang = 'en-US',
}) {
  const updates = {}; // { [tokenIndex]: { status, diff, spoken } }
  let cursor = startIndex;
  let sIdx = 0;
  const LOOKAHEAD = isChinese(lang) ? 3 : 3;
  const totalExpected = expectedTokens.length;

  while (sIdx < spokenTokens.length && cursor < totalExpected) {
    const spoken = spokenTokens[sIdx];
    const isFinalToken = sIdx < finalCount;
    const isLastInterim = !isFinalToken && sIdx === spokenTokens.length - 1;
    const target = expectedTokens[cursor];
    const diff = diffChars(target.word, spoken, lang);

    // 1. Khớp hoàn toàn tại con trỏ hiện tại
    if (diff.isExact) {
      updates[cursor] = {
        status: 'correct',
        diff,
        spoken,
        isInterim: false,
      };
      cursor++;
      sIdx++;
      continue;
    }

    // 2. Xử lý từ ghép/tách âm (VD tiếng Anh: "stopped" STT nghe thành "stop ed" hoặc "do not" vs "don't")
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
        cursor++;
        sIdx += 2;
        continue;
      }
    }

    // 3. Lookahead: kiểm tra xem người dùng có đọc sang 1..LOOKAHEAD từ phía sau không
    let lookaheadMatch = -1;
    const maxLook = Math.min(totalExpected - 1, cursor + LOOKAHEAD);
    for (let k = cursor + 1; k <= maxLook; k++) {
      if (expectedTokens[k].normalized === spoken) {
        lookaheadMatch = k;
        break;
      }
    }

    // Nếu tìm thấy khớp chính xác ở từ kế tiếp trong khi từ hiện tại không đủ tương đồng
    if (lookaheadMatch !== -1) {
      // Nếu từ hiện tại chỉ mới là tiền tố interim chưa đọc xong của lookahead thì không nhảy vội
      if (!isFinalToken && diff.similarity >= 0.65 && lookaheadMatch === cursor + 1 && isLastInterim) {
        updates[cursor] = {
          status: 'partial',
          diff,
          spoken,
          isInterim: true,
        };
        sIdx++;
        break;
      }

      // Đánh dấu các từ bị lướt qua là thiếu (đỏ)
      for (let m = cursor; m < lookaheadMatch; m++) {
        const missedToken = expectedTokens[m];
        updates[m] = {
          status: 'wrong',
          diff: diffChars(missedToken.word, '', lang),
          spoken: '',
          isInterim: false,
        };
      }
      updates[lookaheadMatch] = {
        status: 'correct',
        diff: diffChars(expectedTokens[lookaheadMatch].word, spoken, lang),
        spoken,
        isInterim: false,
      };
      cursor = lookaheadMatch + 1;
      sIdx++;
      continue;
    }

    // 4. Từ interim cuối cùng: hiển thị diff thời gian thực tại con trỏ nhưng chưa đẩy cursor
    if (isLastInterim) {
      updates[cursor] = {
        status: classifyDiff(diff),
        diff,
        spoken,
        isInterim: true,
      };
      sIdx++;
      break;
    }

    // 5. Không phải từ interim cuối: đánh dấu partial/wrong nếu là final hoặc đã có từ tiếp theo
    if (isFinalToken || diff.similarity >= 0.45) {
      updates[cursor] = {
        status: classifyDiff(diff),
        diff,
        spoken,
        isInterim: !isFinalToken,
      };
      cursor++;
      sIdx++;
      continue;
    }

    // Interim nhiễu thấp: giữ preview đỏ nhẹ tại cursor và chờ thêm
    updates[cursor] = {
      status: classifyDiff(diff),
      diff,
      spoken,
      isInterim: true,
    };
    sIdx++;
    break;
  }

  return {
    updates,
    nextCursor: cursor,
  };
}

export const CharDiffEngine = {
  diffChars,
  tokenSimilarity,
  classifyDiff,
  alignSpokenStream,
};
