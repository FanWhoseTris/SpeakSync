import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Tokenizer } from './Tokenizer.js';
import { CharDiffEngine } from './CharDiffEngine.js';

describe('Tokenizer', () => {
  it('tách tiếng Anh giữ dấu câu nhưng bỏ dấu khi so sánh', () => {
    const tokens = Tokenizer.tokenizeText('“Hello,” she stopped well-known!', 'en-US');
    assert.deepEqual(
      tokens.map((t) => t.word),
      ['Hello', 'she', 'stopped', 'well', 'known']
    );
    assert.equal(tokens[0].leadingPunct, '“');
    assert.equal(tokens[0].trailingPunct, ',”');
    assert.equal(tokens[3].trailingPunct, '-');
    assert.equal(tokens[4].trailingPunct, '!');
  });

  it('chuẩn hóa NFC/NFD tiếng Việt và giữ dấu thanh', () => {
    const viNfd = 'tie\u0302\u0301ng Vie\u0323\u0302t!';
    const tokens = Tokenizer.tokenizeText(viNfd, 'vi-VN');
    assert.equal(tokens.length, 2);
    assert.equal(tokens[0].normalized, 'tiếng');
    assert.equal(tokens[1].normalized, 'việt');
    assert.equal(tokens[1].trailingPunct, '!');
  });

  it('tách tiếng Trung theo từng chữ Hán kèm Pinyin đúng ngữ cảnh', () => {
    const tokens = Tokenizer.tokenizeText('你好！今天天气很好。', 'zh-CN');
    assert.equal(tokens.length, 8);
    assert.equal(tokens[0].word, '你');
    assert.equal(tokens[0].pinyin, 'nǐ');
    assert.equal(tokens[1].word, '好');
    assert.equal(tokens[1].pinyin, 'hǎo');
    assert.equal(tokens[1].trailingPunct, '！');
    assert.equal(tokens[7].trailingPunct, '。');
  });

  it('xử lý chính xác từ đa âm tiếng Trung (银行)', () => {
    const tokens = Tokenizer.tokenizeText('银行很好，我走在路上', 'zh-CN');
    assert.equal(tokens[1].word, '行');
    assert.equal(tokens[1].pinyin, 'háng');
  });

  it('chia đoạn (chunk) theo dấu kết câu và xuống dòng cho EN/ZH', () => {
    const en = Tokenizer.tokenizeText('First sentence. Second one!\nThird line?', 'en-US');
    const enChunks = Tokenizer.splitTokensIntoChunks(en);
    assert.equal(enChunks.length, 3);
    assert.equal(enChunks[0].startIndex, 0);
    assert.equal(enChunks[0].endIndex, 1);
    assert.equal(Tokenizer.reconstructChunkText(en, enChunks[1], 'en-US'), 'Second one!');
    assert.equal(Tokenizer.findChunkIndexForToken(enChunks, 4), 2);

    const zh = Tokenizer.tokenizeText('你好。今天天气很好！我们去散步吧？', 'zh-CN');
    const zhChunks = Tokenizer.splitTokensIntoChunks(zh);
    assert.equal(zhChunks.length, 3);
    assert.equal(Tokenizer.reconstructChunkText(zh, zhChunks[0], 'zh-CN'), '你好。');
  });
});

describe('CharDiffEngine', () => {
  it('so khớp chi tiết "stopped" vs "stop" (stop xanh, ped đỏ)', () => {
    const diff = CharDiffEngine.diffChars('stopped', 'stop', 'en-US');
    assert.equal(diff.isExact, false);
    assert.deepEqual(diff.segments, [
      { text: 'stop', status: 'match' },
      { text: 'ped', status: 'missing' },
    ]);
  });

  it('giữ nguyên chữ hoa khi hiển thị diff', () => {
    const diff = CharDiffEngine.diffChars('Stopped', 'stop', 'en-US');
    assert.deepEqual(diff.segments, [
      { text: 'Stop', status: 'match' },
      { text: 'ped', status: 'missing' },
    ]);
  });

  it('tìm lỗi thiếu ký tự giữa từ bằng LCS (beautiful vs beatiful)', () => {
    const diff = CharDiffEngine.diffChars('beautiful', 'beatiful', 'en-US');
    assert.equal(diff.isExact, false);
    const nonMatch = diff.segments
      .filter((s) => s.status !== 'match')
      .map((s) => s.text)
      .join('');
    assert.equal(nonMatch, 'u');
  });

  it('phát hiện sai thanh điệu tiếng Việt (má vs ma) và khớp NFC/NFD', () => {
    const nfcExact = CharDiffEngine.diffChars('tiếng', 'tie\u0302\u0301ng', 'vi-VN');
    assert.equal(nfcExact.isExact, true);

    const toneMiss = CharDiffEngine.diffChars('má', 'ma', 'vi-VN');
    assert.equal(toneMiss.isExact, false);
    assert.deepEqual(toneMiss.segments, [
      { text: 'm', status: 'match' },
      { text: 'á', status: 'wrong' },
    ]);
  });

  it('căn chỉnh dòng chảy STT: interim giữ tại con trỏ, final tiến con trỏ', () => {
    const streamTokens = Tokenizer.tokenizeText('she stopped quickly', 'en-US');

    const interim = CharDiffEngine.alignSpokenStream({
      expectedTokens: streamTokens,
      spokenTokens: ['she', 'stop'],
      startIndex: 0,
      finalCount: 1,
      lang: 'en-US',
    });
    assert.equal(interim.updates[0].status, 'correct');
    assert.equal(interim.updates[1].status, 'partial');
    assert.equal(interim.nextCursor, 1);

    const finalRes = CharDiffEngine.alignSpokenStream({
      expectedTokens: streamTokens,
      spokenTokens: ['she', 'stop'],
      startIndex: 0,
      finalCount: 2,
      lang: 'en-US',
    });
    assert.equal(finalRes.updates[1].status, 'partial');
    assert.equal(finalRes.nextCursor, 2);
  });

  it('tự động bắt kịp luồng đọc (lookahead) khi người dùng bỏ sót 1 từ', () => {
    const streamTokens = Tokenizer.tokenizeText('she stopped quickly', 'en-US');
    const look = CharDiffEngine.alignSpokenStream({
      expectedTokens: streamTokens,
      spokenTokens: ['she', 'quickly'],
      startIndex: 0,
      finalCount: 2,
      lang: 'en-US',
    });
    assert.equal(look.updates[0].status, 'correct');
    assert.equal(look.updates[1].status, 'wrong');
    assert.equal(look.updates[2].status, 'correct');
    assert.equal(look.nextCursor, 3);
  });

  it('khớp từ bị STT tách đôi ("stop" + "ped" vs "stopped")', () => {
    const streamTokens = Tokenizer.tokenizeText('she stopped here', 'en-US');
    const res = CharDiffEngine.alignSpokenStream({
      expectedTokens: streamTokens,
      spokenTokens: ['she', 'stop', 'ped', 'here'],
      startIndex: 0,
      finalCount: 4,
      lang: 'en-US',
    });
    assert.equal(res.updates[1].status, 'correct');
    assert.equal(res.updates[2].status, 'correct');
    assert.equal(res.nextCursor, 3);
  });
});
