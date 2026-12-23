import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Header } from './components/Header.jsx';
import { StatusBanner } from './components/StatusBanner.jsx';
import { InputPanel } from './components/InputPanel.jsx';
import { TranscriptPanel } from './components/TranscriptPanel.jsx';
import { PracticeStage } from './components/PracticeStage.jsx';
import { ControlBar } from './components/ControlBar.jsx';
import { DictionaryPopover } from './components/DictionaryPopover.jsx';
import { ScoreModal } from './components/ScoreModal.jsx';
import { ShortcutsModal } from './components/ShortcutsModal.jsx';
import { SAMPLE_TEXTS } from './data/sampleTexts.js';
import { Tokenizer } from './modules/Tokenizer.js';
import { CharDiffEngine } from './modules/CharDiffEngine.js';
import { SpeechController, isSpeechSupported } from './modules/SpeechController.js';
import { TTSController } from './modules/TTSController.js';

const THEME_STORAGE_KEY = 'speaksync-theme';

function computeStats(tokens, tokenStates) {
  let correct = 0;
  let wrong = 0;
  let skipped = 0;

  for (let i = 0; i < tokens.length; i++) {
    const st = tokenStates[i]?.status;
    if (st === 'correct') correct++;
    else if (st === 'wrong' || st === 'partial') wrong++;
    else if (st === 'skipped') skipped++;
  }

  return { correct, wrong, skipped };
}

export default function App() {
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) || 'dark';
    } catch {
      return 'dark';
    }
  });
  const [lang, setLang] = useState('en-US');
  const [showPinyin, setShowPinyin] = useState(true);
  const [draftText, setDraftText] = useState(SAMPLE_TEXTS['en-US'][0].text);
  const [activeText, setActiveText] = useState(SAMPLE_TEXTS['en-US'][0].text);
  const [inputExpanded, setInputExpanded] = useState(true);

  const [tokens, setTokens] = useState(() =>
    Tokenizer.tokenizeText(SAMPLE_TEXTS['en-US'][0].text, 'en-US')
  );
  const [tokenStates, setTokenStates] = useState({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [chunkMode, setChunkMode] = useState(false);
  const [retryMode, setRetryMode] = useState(false);

  const chunks = useMemo(() => Tokenizer.splitTokensIntoChunks(tokens), [tokens]);
  const currentChunkIndex = useMemo(
    () => Tokenizer.findChunkIndexForToken(chunks, currentIndex),
    [chunks, currentIndex]
  );

  const [speechState, setSpeechState] = useState('idle');
  const [speechRate, setSpeechRate] = useState(1.0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const speechSupported = useMemo(() => isSpeechSupported(), []);
  const [banner, setBanner] = useState(() =>
    speechSupported
      ? null
      : {
          type: 'warning',
          message:
            'Trình duyệt hiện tại không hỗ trợ Web Speech API để nhận diện giọng nói. Bạn vẫn có thể nghe mẫu TTS và tra nghĩa, nhưng để chấm phát âm hãy mở SpeakSync bằng Google Chrome hoặc Microsoft Edge.',
        }
  );

  const [fullFinal, setFullFinal] = useState('');
  const [segmentInterim, setSegmentInterim] = useState('');
  const [mismatch, setMismatch] = useState(null);

  const [dictTarget, setDictTarget] = useState(null);
  const [scoreSummary, setScoreSummary] = useState(null);
  const [scoreModalOpen, setScoreModalOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const isListening = speechState === 'listening' || speechState === 'restarting';

  // Refs tránh stale closure bên trong callbacks của Web Speech API & keyboard listeners
  const speechRef = useRef(null);
  const tokensRef = useRef(tokens);
  const tokenStatesRef = useRef(tokenStates);
  const currentIndexRef = useRef(currentIndex);
  const anchorIndexRef = useRef(0);
  const langRef = useRef(lang);
  const elapsedMsRef = useRef(0);
  const sessionStartRef = useRef(null);
  const originalTokensBackupRef = useRef(null);
  const originalTextBackupRef = useRef('');

  useEffect(() => {
    tokensRef.current = tokens;
  }, [tokens]);

  useEffect(() => {
    tokenStatesRef.current = tokenStates;
  }, [tokenStates]);

  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);

  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  // Đồng bộ dark/light theme lên thẻ <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage error
    }
  }, [theme]);

  const stopTimer = useCallback(() => {
    if (sessionStartRef.current != null) {
      elapsedMsRef.current += Date.now() - sessionStartRef.current;
      sessionStartRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    if (sessionStartRef.current == null) {
      sessionStartRef.current = Date.now();
    }
  }, []);

  const resetTimer = useCallback(() => {
    elapsedMsRef.current = 0;
    sessionStartRef.current = null;
  }, []);

  // Xử lý kết quả nhận diện giọng nói từ SpeechController
  const handleSpeechResult = useCallback(
    ({ fullFinal: incomingFinal, segmentFinal, segmentInterim: incomingInterim }) => {
      setFullFinal(incomingFinal);
      setSegmentInterim(incomingInterim);

      const activeTokens = tokensRef.current;
      if (!activeTokens.length) return;

      const curLang = langRef.current;
      const finalWords = Tokenizer.tokenizeTranscript(segmentFinal, curLang);
      const interimWords = Tokenizer.tokenizeTranscript(incomingInterim, curLang);
      const combined = [...finalWords, ...interimWords];
      if (!combined.length) return;

      const { updates, nextCursor, mismatch: nextMismatch } = CharDiffEngine.alignSpokenStream({
        expectedTokens: activeTokens,
        spokenTokens: combined,
        startIndex: anchorIndexRef.current,
        finalCount: finalWords.length,
        lang: curLang,
      });

      setMismatch(nextMismatch || null);

      setTokenStates((prev) => {
        let changed = false;
        const next = { ...prev };

        // Xóa trạng thái preview interim cũ (từ anchor trở đi) nếu không còn khớp ở lượt này
        const anchor = anchorIndexRef.current;
        for (const [k, val] of Object.entries(next)) {
          const idx = Number(k);
          if (idx >= anchor && val?.isInterim && !(k in updates)) {
            delete next[k];
            changed = true;
          }
        }

        for (const [k, val] of Object.entries(updates)) {
          next[k] = val;
          changed = true;
        }

        if (!changed) return prev;
        tokenStatesRef.current = next;
        return next;
      });

      if (nextCursor !== currentIndexRef.current) {
        const clamped = Math.min(nextCursor, activeTokens.length);
        currentIndexRef.current = clamped;
        setCurrentIndex(clamped);
      }
    },
    []
  );

  // Khởi tạo SpeechController 1 lần duy nhất
  useEffect(() => {
    const controller = new SpeechController({
      onResult: handleSpeechResult,
      onStateChange: (state) => {
        setSpeechState(state);
        if (state === 'listening') {
          startTimer();
        } else if (state === 'idle' || state === 'error') {
          stopTimer();
        }
      },
      onError: ({ message, fatal }) => {
        setBanner({ type: fatal ? 'error' : 'warning', message });
      },
      onNotice: (msg) => {
        // Chỉ hiện thông báo nhẹ nếu không có banner lỗi quan trọng
        setBanner((prev) => (prev?.type === 'error' ? prev : { type: 'info', message: msg }));
      },
    });
    speechRef.current = controller;

    return () => {
      controller.destroy();
      TTSController.stop();
    };
  }, [handleSpeechResult, startTimer, stopTimer]);

  const stopMic = useCallback(() => {
    speechRef.current?.stop();
    stopTimer();
  }, [stopTimer]);

  const startMic = useCallback(() => {
    if (!tokensRef.current.length) return;
    TTSController.stop();
    setIsSpeaking(false);
    setBanner((prev) => (prev?.type === 'info' ? null : prev));
    // Nếu đang đứng ở cuối bài, nhảy lại đầu để đọc lại mượt mà
    if (currentIndexRef.current >= tokensRef.current.length) {
      currentIndexRef.current = 0;
      anchorIndexRef.current = 0;
      setCurrentIndex(0);
    } else {
      anchorIndexRef.current = currentIndexRef.current;
    }
    speechRef.current?.resetAnchor();
    speechRef.current?.start(langRef.current);
  }, []);

  const toggleMic = useCallback(() => {
    if (speechRef.current?.shouldListen) {
      stopMic();
    } else {
      startMic();
    }
  }, [startMic, stopMic]);

  const resetPracticeState = useCallback(
    (newTokens, nextText = null) => {
      stopMic();
      TTSController.stop();
      setIsSpeaking(false);
      setDictTarget(null);
      setScoreModalOpen(false);
      setTokens(newTokens);
      tokensRef.current = newTokens;
      const newChunks = Tokenizer.splitTokensIntoChunks(newTokens);
      setChunkMode(newTokens.length > 80 && newChunks.length > 1);
      setTokenStates({});
      tokenStatesRef.current = {};
      setCurrentIndex(0);
      currentIndexRef.current = 0;
      anchorIndexRef.current = 0;
      setFullFinal('');
      setSegmentInterim('');
      setMismatch(null);
      resetTimer();
      speechRef.current?.clearAll();
      if (nextText !== null) {
        setActiveText(nextText);
      }
    },
    [resetTimer, stopMic]
  );

  const handleLoadText = useCallback(() => {
    const trimmed = draftText.trim();
    if (!trimmed) return;
    const newTokens = Tokenizer.tokenizeText(trimmed, lang);
    setRetryMode(false);
    originalTokensBackupRef.current = null;
    originalTextBackupRef.current = '';
    resetPracticeState(newTokens, trimmed);
    if (window.innerWidth <= 960) {
      setInputExpanded(false);
    }
    setBanner(null);
  }, [draftText, lang, resetPracticeState]);

  const handleSelectSample = useCallback((text) => {
    setDraftText(text);
  }, []);

  const handleLangChange = useCallback(
    (newLang) => {
      setLang(newLang);
      langRef.current = newLang;
      speechRef.current?.setLang(newLang);

      const sample = SAMPLE_TEXTS[newLang]?.[0]?.text || '';
      setDraftText(sample);
      setRetryMode(false);
      originalTokensBackupRef.current = null;
      originalTextBackupRef.current = '';
      const newTokens = Tokenizer.tokenizeText(sample, newLang);
      resetPracticeState(newTokens, sample);
      setBanner(null);
    },
    [resetPracticeState]
  );

  const handleResetSession = useCallback(() => {
    resetPracticeState(tokensRef.current);
    setBanner(null);
  }, [resetPracticeState]);

  const jumpToIndex = useCallback((idx) => {
    const total = tokensRef.current.length;
    if (!total) return;
    const clamped = Math.max(0, Math.min(idx, total - 1));
    currentIndexRef.current = clamped;
    anchorIndexRef.current = clamped;
    setCurrentIndex(clamped);
    setSegmentInterim('');
    setMismatch(null);
    speechRef.current?.resetAnchor();
  }, []);

  const handlePrevChunk = useCallback(() => {
    if (!chunks.length || currentChunkIndex <= 0) return;
    jumpToIndex(chunks[currentChunkIndex - 1].startIndex);
  }, [chunks, currentChunkIndex, jumpToIndex]);

  const handleNextChunk = useCallback(() => {
    if (!chunks.length || currentChunkIndex >= chunks.length - 1) return;
    jumpToIndex(chunks[currentChunkIndex + 1].startIndex);
  }, [chunks, currentChunkIndex, jumpToIndex]);

  const handleToggleChunkMode = useCallback(() => {
    setChunkMode((prev) => !prev);
  }, []);

  // Bỏ qua từ hiện tại (Skip)
  const handleSkip = useCallback(() => {
    const cur = currentIndexRef.current;
    const total = tokensRef.current.length;
    if (cur >= total) return;

    setTokenStates((prev) => {
      const next = {
        ...prev,
        [cur]: {
          status: 'skipped',
          diff: null,
          spoken: '',
          isInterim: false,
        },
      };
      tokenStatesRef.current = next;
      return next;
    });

    const nextIdx = Math.min(cur + 1, total);
    currentIndexRef.current = nextIdx;
    anchorIndexRef.current = nextIdx;
    setCurrentIndex(nextIdx);
    setSegmentInterim('');
    setMismatch(null);
    speechRef.current?.resetAnchor();
  }, []);

  // Lùi lại từ bị đọc sai gần nhất (hoặc từ ngay trước đó)
  const handlePrevWrong = useCallback(() => {
    const cur = currentIndexRef.current;
    if (cur <= 0) return;

    const states = tokenStatesRef.current;
    let target = -1;
    for (let i = cur - 1; i >= 0; i--) {
      const st = states[i]?.status;
      if (st === 'wrong' || st === 'partial' || st === 'skipped') {
        target = i;
        break;
      }
    }

    if (target === -1) {
      target = cur - 1;
    }

    jumpToIndex(target);
  }, [jumpToIndex]);

  // Phát âm mẫu 1 từ bằng TTS
  const handleSpeakWord = useCallback(
    (word) => {
      if (!word) return;
      TTSController.speak(word, langRef.current, {
        rate: speechRate,
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
        onError: (msg) => {
          setIsSpeaking(false);
          setBanner({ type: 'warning', message: msg });
        },
      });
    },
    [speechRate]
  );

  // Nghe cả đoạn bằng TTS (nếu đang bật chế độ chia đoạn thì đọc đúng đoạn hiện tại)
  const handlePlayAll = useCallback(() => {
    if (!tokensRef.current.length) return;
    // Tắt mic trước khi đọc mẫu để mic không tự thu lại tiếng TTS
    if (speechRef.current?.shouldListen) {
      stopMic();
    }
    let textToSpeak;
    if (retryMode) {
      textToSpeak = tokensRef.current
        .map((t) => t.word)
        .join(langRef.current.startsWith('zh') ? '，' : ', ');
    } else if (chunkMode && chunks.length > 1 && chunks[currentChunkIndex]) {
      textToSpeak = Tokenizer.reconstructChunkText(
        tokensRef.current,
        chunks[currentChunkIndex],
        langRef.current
      );
    } else {
      textToSpeak = activeText;
    }

    TTSController.speak(textToSpeak, langRef.current, {
      rate: speechRate,
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
      onError: (msg) => {
        setIsSpeaking(false);
        setBanner({ type: 'warning', message: msg });
      },
    });
  }, [activeText, chunkMode, chunks, currentChunkIndex, retryMode, speechRate, stopMic]);

  const handleStopTTS = useCallback(() => {
    TTSController.stop();
    setIsSpeaking(false);
  }, []);

  // Bấm vào bất kỳ từ nào trên đoạn mẫu: nghe phát âm riêng & mở popover tra nghĩa
  const handleTokenClick = useCallback(
    (idx, element, options = {}) => {
      const token = tokensRef.current[idx];
      if (!token) return;
      handleSpeakWord(token.word);
      if (!options.speakOnly) {
        const rect = element ? element.getBoundingClientRect() : null;
        setDictTarget({ index: idx, token, rect });
      }
    },
    [handleSpeakWord]
  );

  const handleLookupCurrent = useCallback(() => {
    if (!tokensRef.current.length) return;
    const idx = Math.min(currentIndexRef.current, tokensRef.current.length - 1);
    const token = tokensRef.current[idx];
    handleSpeakWord(token.word);
    setDictTarget({ index: idx, token, rect: null });
  }, [handleSpeakWord]);

  const handlePlayCurrentWord = useCallback(() => {
    if (!tokensRef.current.length) return;
    const idx = Math.min(currentIndexRef.current, tokensRef.current.length - 1);
    handleSpeakWord(tokensRef.current[idx].word);
  }, [handleSpeakWord]);

  const handleClearTranscript = useCallback(() => {
    setFullFinal('');
    setSegmentInterim('');
    setMismatch(null);
    speechRef.current?.clearAll();
  }, []);

  // Chấm điểm & mở modal tổng kết
  const handleFinishAndScore = useCallback(() => {
    stopMic();
    TTSController.stop();
    setIsSpeaking(false);

    const activeTokens = tokensRef.current;
    const states = tokenStatesRef.current;
    let correctCount = 0;
    let wrongCount = 0;
    let skippedCount = 0;
    const reviewTokens = [];

    for (let i = 0; i < activeTokens.length; i++) {
      const token = activeTokens[i];
      const st = states[i];
      const status = st?.status || 'pending';

      if (status === 'correct') {
        correctCount++;
      } else if (status === 'skipped') {
        skippedCount++;
        reviewTokens.push({
          ...token,
          status: 'skipped',
          spoken: '',
        });
      } else {
        // 'wrong', 'partial', hoặc chưa đọc khi bấm Chấm điểm
        wrongCount++;
        reviewTokens.push({
          ...token,
          status: status === 'partial' ? 'partial' : 'wrong',
          spoken: st?.spoken || '',
        });
      }
    }

    const totalCount = activeTokens.length;
    const accuracy = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
    const durationSec = Math.max(1, elapsedMsRef.current / 1000);
    const attemptedCount = correctCount + wrongCount - activeTokens.filter((_, i) => !states[i]).length;
    const wpm =
      elapsedMsRef.current > 0
        ? Math.round((Math.max(0, attemptedCount) / durationSec) * 60)
        : 0;

    setScoreSummary({
      accuracy,
      correctCount,
      wrongCount,
      skippedCount,
      totalCount,
      durationSec: elapsedMsRef.current / 1000,
      wpm,
      reviewTokens,
    });
    setScoreModalOpen(true);
  }, [stopMic]);

  // Chế độ luyện lại chỉ các từ sai / bỏ qua
  const handleRetryWrongWords = useCallback(() => {
    if (!scoreSummary?.reviewTokens?.length) return;
    if (!retryMode) {
      originalTokensBackupRef.current = tokensRef.current;
      originalTextBackupRef.current = activeText;
    }
    const retryTokens = Tokenizer.buildRetryTokens(scoreSummary.reviewTokens, langRef.current);
    setRetryMode(true);
    resetPracticeState(retryTokens);
    setBanner({
      type: 'info',
      message: `Đang ở chế độ luyện lại ${retryTokens.length} từ cần cải thiện. Đọc xong bấm “Chấm điểm” hoặc thoát chế độ để quay về đoạn gốc.`,
    });
  }, [activeText, resetPracticeState, retryMode, scoreSummary]);

  const handleExitRetryMode = useCallback(() => {
    if (originalTokensBackupRef.current) {
      setRetryMode(false);
      resetPracticeState(originalTokensBackupRef.current, originalTextBackupRef.current);
      originalTokensBackupRef.current = null;
      originalTextBackupRef.current = '';
      setBanner(null);
    }
  }, [resetPracticeState]);

  const handleRestartFull = useCallback(() => {
    if (retryMode && originalTokensBackupRef.current) {
      handleExitRetryMode();
    } else {
      handleResetSession();
    }
  }, [handleExitRetryMode, handleResetSession, retryMode]);

  // Phím tắt: Space (Bật/tắt Mic), ArrowRight (Bỏ qua), ArrowLeft (Lùi về từ sai), R (Nghe lại từ hiện tại)
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      const isTyping =
        tag === 'textarea' ||
        tag === 'input' ||
        tag === 'select' ||
        e.target?.isContentEditable;
      if (isTyping || e.ctrlKey || e.metaKey || e.altKey) return;
      if (scoreModalOpen || shortcutsOpen) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (tokensRef.current.length && speechSupported) {
          toggleMic();
        }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleSkip();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrevWrong();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        if (tokensRef.current.length) {
          const idx = Math.min(currentIndexRef.current, tokensRef.current.length - 1);
          handleSpeakWord(tokensRef.current[idx].word);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handlePrevWrong,
    handleSkip,
    handleSpeakWord,
    scoreModalOpen,
    shortcutsOpen,
    speechSupported,
    toggleMic,
  ]);

  const stats = useMemo(() => computeStats(tokens, tokenStates), [tokens, tokenStates]);

  return (
    <div className="app-shell">
      <Header
        lang={lang}
        onLangChange={handleLangChange}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        showPinyin={showPinyin}
        onTogglePinyin={() => setShowPinyin((prev) => !prev)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      <StatusBanner
        type={banner?.type}
        message={banner?.message}
        onDismiss={() => setBanner(null)}
      />

      <div className="workspace-grid">
        <aside className="sidebar-col">
          <InputPanel
            lang={lang}
            draftText={draftText}
            onDraftChange={setDraftText}
            onLoadText={handleLoadText}
            onSelectSample={handleSelectSample}
            isExpanded={inputExpanded}
            onToggleExpand={() => setInputExpanded((prev) => !prev)}
            tokenCount={tokens.length}
          />

          <TranscriptPanel
            speechState={speechState}
            fullFinal={fullFinal}
            segmentInterim={segmentInterim}
            mismatch={mismatch}
            onClearTranscript={handleClearTranscript}
          />
        </aside>

        <main className="main-col">
          <PracticeStage
            tokens={tokens}
            tokenStates={tokenStates}
            currentIndex={currentIndex}
            lang={lang}
            showPinyin={showPinyin}
            speechState={speechState}
            retryMode={retryMode}
            onExitRetryMode={handleExitRetryMode}
            onTokenClick={handleTokenClick}
            stats={stats}
            chunks={chunks}
            chunkMode={chunkMode}
            currentChunkIndex={currentChunkIndex}
            onPrevChunk={handlePrevChunk}
            onNextChunk={handleNextChunk}
            onToggleChunkMode={handleToggleChunkMode}
          />

          <ControlBar
            isListening={isListening}
            isSpeaking={isSpeaking}
            speechSupported={speechSupported}
            hasTokens={tokens.length > 0}
            canSkip={currentIndex < tokens.length}
            canPrevWrong={currentIndex > 0}
            speechRate={speechRate}
            onRateChange={setSpeechRate}
            onToggleMic={toggleMic}
            onSkip={handleSkip}
            onPrevWrong={handlePrevWrong}
            onFinishAndScore={handleFinishAndScore}
            onPlayAll={handlePlayAll}
            onPlayCurrentWord={handlePlayCurrentWord}
            onStopTTS={handleStopTTS}
            onLookupCurrent={handleLookupCurrent}
            onResetSession={handleResetSession}
          />
        </main>
      </div>

      <DictionaryPopover
        target={dictTarget}
        lang={lang}
        onClose={() => setDictTarget(null)}
        onSpeakWord={handleSpeakWord}
        onJumpToToken={jumpToIndex}
      />

      <ScoreModal
        isOpen={scoreModalOpen}
        summary={scoreSummary}
        lang={lang}
        onClose={() => setScoreModalOpen(false)}
        onSpeakWord={handleSpeakWord}
        onRetryWrongWords={handleRetryWrongWords}
        onRestartFull={handleRestartFull}
      />

      <ShortcutsModal
        isOpen={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
    </div>
  );
}
