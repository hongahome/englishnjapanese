import { useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Loader2,
  Mic,
  Sparkles,
  Square,
  Trash2,
  Turtle,
  Volume2,
} from 'lucide-react';
import { FuriganaText } from './FuriganaText';
import { OtterMascot } from './OtterMascot';
import type { PlaybackStatus } from '../hooks/useVoicePlayer';
import type { FuriganaSegment, GrammarDiagnostic, JaPoliteness, Language } from '../types';

interface GrammarClinicProps {
  language: Language;
  jaPoliteness: JaPoliteness;
  onJaPolitenessChange: (tone: JaPoliteness) => void;
  showFurigana: boolean;
  speechRate: number;
  playbackStatus: PlaybackStatus;
  activeClipId: string | null;
  onSpeak: (text: string, lang: Language, options?: { rate?: number; clipId?: string }) => void;
  onStopSpeak: () => void;
  // Shared speech input state
  isListening: boolean;
  isTranscribing: boolean;
  interimText: string;
  voiceTarget: 'chat' | 'clinic_input' | 'clinic_shadow';
  onStartClinicInputVoice: () => void;
  onStartShadowVoice: () => void;
  onStopVoice: () => void;
  // Clinic state
  inputDraft: string;
  onInputDraftChange: (val: string) => void;
  isDiagnosing: boolean;
  currentResult: GrammarDiagnostic | null;
  shadowSpokenText: string;
  onDiagnose: (text: string) => void;
  history: GrammarDiagnostic[];
  onSelectHistory: (item: GrammarDiagnostic) => void;
  onDeleteHistory: (id: string) => void;
  // Pocket phrasebook
  isPhraseSaved: (phrase: string) => boolean;
  onToggleSavePhrase: (payload: {
    language: Language;
    phrase: string;
    furigana?: FuriganaSegment[];
    original?: string;
    noteZh: string;
    source: 'clinic';
  }) => void;
}

interface ShadowWordMatch {
  token: string;
  matched: boolean;
}

export function evaluateShadowing(
  target: string,
  spoken: string,
  language: Language
): { score: number; tokens: ShadowWordMatch[] } {
  const cleanTarget = target.trim();
  const cleanSpoken = spoken.trim();
  if (!cleanTarget || !cleanSpoken) return { score: 0, tokens: [] };

  if (language === 'ja') {
    const normalizeJa = (s: string) =>
      s.replace(/[\s、。！？「」『』・,.!?]/g, '').toLowerCase();
    const tChars = Array.from(normalizeJa(cleanTarget));
    const sSet = normalizeJa(cleanSpoken);
    if (tChars.length === 0) return { score: 0, tokens: [] };
    let hits = 0;
    const tokens = tChars.map((ch) => {
      const matched = sSet.includes(ch);
      if (matched) hits += 1;
      return { token: ch, matched };
    });
    return { score: Math.round((hits / tChars.length) * 100), tokens };
  }

  const normalizeWord = (w: string) => w.toLowerCase().replace(/[^a-z0-9']/g, '');
  const targetWords = cleanTarget.split(/\s+/).filter(Boolean);
  const spokenSet = new Set(
    cleanSpoken
      .split(/\s+/)
      .map(normalizeWord)
      .filter(Boolean)
  );
  if (targetWords.length === 0) return { score: 0, tokens: [] };
  let hits = 0;
  const tokens = targetWords.map((word) => {
    const norm = normalizeWord(word);
    const matched = norm.length > 0 && spokenSet.has(norm);
    if (matched) hits += 1;
    return { token: word, matched };
  });
  return { score: Math.round((hits / targetWords.length) * 100), tokens };
}

export function GrammarClinic({
  language,
  jaPoliteness,
  onJaPolitenessChange,
  showFurigana,
  speechRate,
  playbackStatus,
  activeClipId,
  onSpeak,
  onStopSpeak,
  isListening,
  isTranscribing,
  interimText,
  voiceTarget,
  onStartClinicInputVoice,
  onStartShadowVoice,
  onStopVoice,
  inputDraft,
  onInputDraftChange,
  isDiagnosing,
  currentResult,
  shadowSpokenText,
  onDiagnose,
  history,
  onSelectHistory,
  onDeleteHistory,
  isPhraseSaved,
  onToggleSavePhrase,
}: GrammarClinicProps) {
  const [shadowTarget, setShadowTarget] = useState<'upgraded' | 'corrected'>('upgraded');

  const activeShadowSentence = currentResult
    ? shadowTarget === 'upgraded'
      ? currentResult.upgradedText
      : currentResult.correctedText
    : '';

  const shadowResult = useMemo(() => {
    if (!activeShadowSentence || !shadowSpokenText) return null;
    return evaluateShadowing(
      activeShadowSentence,
      shadowSpokenText,
      currentResult?.language || language
    );
  }, [activeShadowSentence, currentResult?.language, language, shadowSpokenText]);

  const isClinicInputListening = isListening && voiceTarget === 'clinic_input';
  const isShadowListening = isListening && voiceTarget === 'clinic_shadow';

  const renderAudioBtn = (text: string, lang: Language, clipId: string, slow = false) => {
    const active = activeClipId === clipId && playbackStatus !== 'idle';
    const loading = activeClipId === clipId && playbackStatus === 'loading';
    return (
      <button
        type="button"
        onClick={() => {
          if (active) {
            onStopSpeak();
          } else {
            onSpeak(text, lang, { rate: slow ? 0.75 : speechRate, clipId });
          }
        }}
        className={`min-h-[40px] px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
          active
            ? 'bg-[#c97a4b] text-white'
            : slow
              ? 'bg-[#f3eadc] text-[#3d2c24] hover:bg-[#e8dbc8]'
              : 'bg-[#4a7c8c] text-white hover:bg-[#386270]'
        }`}
      >
        {loading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : active ? (
          <Square className="w-3 h-3 fill-current" />
        ) : slow ? (
          <Turtle className="w-3.5 h-3.5" />
        ) : (
          <Volume2 className="w-3.5 h-3.5" />
        )}
        <span>{active ? '停止' : slow ? '慢速' : '自然朗讀'}</span>
      </button>
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* LEFT COLUMN: Input Composer + Saved Clinic History */}
      <div className="lg:col-span-5 space-y-4">
        <section className="rounded-3xl bg-white border border-[#e5d9c8] p-4 sm:p-5 space-y-4 shadow-[0_6px_24px_rgba(61,44,36,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-[#3d2c24]">
                文法與道地表達精修室
              </h2>
              <div className="flex items-center gap-1.5 text-xs text-[#786357] mt-0.5">
                <span>{language === 'en' ? '英語模式（美式 / 雅思）' : '日文 N2 模式'}</span>
                {language === 'ja' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{jaPoliteness === 'casual' ? '同齡常體 タメ口' : '親切禮貌體 です・ます'}</span>
                  </>
                )}
              </div>
            </div>
            <OtterMascot
              mood={isDiagnosing ? 'thinking' : isClinicInputListening ? 'listening' : 'idle'}
              size="sm"
            />
          </div>

          {language === 'ja' && (
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#f3eadc]">
              <button
                type="button"
                onClick={() => onJaPolitenessChange('polite')}
                className={`min-h-[38px] rounded-xl text-xs font-semibold transition-all ${
                  jaPoliteness === 'polite' ? 'bg-white text-[#3d2c24] shadow-xs' : 'text-[#786357]'
                }`}
              >
                親切禮貌體（です・ます）
              </button>
              <button
                type="button"
                onClick={() => onJaPolitenessChange('casual')}
                className={`min-h-[38px] rounded-xl text-xs font-semibold transition-all ${
                  jaPoliteness === 'casual' ? 'bg-white text-[#3d2c24] shadow-xs' : 'text-[#786357]'
                }`}
              >
                同齡朋友常體（タメ口）
              </button>
            </div>
          )}

          <div className="space-y-2">
            <textarea
              rows={4}
              value={isClinicInputListening && interimText ? interimText : inputDraft}
              onChange={(e) => onInputDraftChange(e.target.value)}
              placeholder={
                language === 'en'
                  ? '輸入或唸出你想表達的英文句子（例如：Yesterday I go to a café and drawing my favorite anime character for two hour...）'
                  : '輸入或唸出你想表達的日文句子（例如：昨日友達と京都へ行って、とても美味しい抹茶を飲みましたけど、ちょっと高かったです...）'
              }
              className="w-full rounded-2xl bg-[#fcfaf5] border border-[#e5d9c8] p-3.5 text-sm sm:text-[15px] leading-relaxed text-[#3d2c24] placeholder:text-[#786357]/70 focus:outline-none focus:ring-2 focus:ring-[#4a7c8c]/35 resize-none"
            />

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                disabled={isTranscribing || isDiagnosing}
                onClick={() =>
                  isClinicInputListening ? onStopVoice() : onStartClinicInputVoice()
                }
                className={`flex-1 min-h-[46px] px-4 rounded-2xl text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors ${
                  isClinicInputListening
                    ? 'bg-[#c97a4b] text-white'
                    : 'bg-[#f3eadc] text-[#3d2c24] hover:bg-[#e8dbc8]'
                }`}
              >
                {isTranscribing && voiceTarget === 'clinic_input' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>AI 轉寫語音中...</span>
                  </>
                ) : isClinicInputListening ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>停止收音</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    <span>說出我想表達的句子</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={!inputDraft.trim() || isDiagnosing || isClinicInputListening}
                onClick={() => onDiagnose(inputDraft.trim())}
                className="flex-1 min-h-[46px] px-4 rounded-2xl bg-[#4a7c8c] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#386270] disabled:opacity-45 transition-colors"
              >
                {isDiagnosing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>小水獺精修中...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>幫我診斷修改</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* Recent Saved Diagnostics (Synced across iPhone & iPad) */}
        <section className="rounded-3xl bg-[#f8f2e7] border border-[#e5d9c8] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#3d2c24]">過往精修口袋紀錄</h3>
            <span className="text-xs text-[#786357] font-mono-num">{history.length} 筆</span>
          </div>

          {history.length === 0 ? (
            <p className="text-xs text-[#786357] py-4 text-center">
              診斷過的句子會自動收錄在這裡，隨時點開複習或再跟讀一次。
            </p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {history.map((item) => {
                const selected = currentResult?.id === item.id;
                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl p-3 border transition-colors flex items-start justify-between gap-2 ${
                      selected
                        ? 'bg-white border-[#4a7c8c]'
                        : 'bg-[#fcfaf5] border-[#e8decf] hover:border-[#4a7c8c]/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectHistory(item)}
                      className="flex-1 min-w-0 text-left space-y-1"
                    >
                      <div className="flex items-center gap-1.5 text-[11px] text-[#786357]">
                        <span>{item.language === 'en' ? '英語' : '日文 N2'}</span>
                        {typeof item.shadowScore === 'number' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#5e8b73] font-medium font-mono-num">
                              跟讀 {item.shadowScore}%
                            </span>
                          </>
                        )}
                      </div>
                      <div className="text-xs font-semibold text-[#3d2c24] line-clamp-2 leading-snug">
                        {item.upgradedText}
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label="刪除此紀錄"
                      onClick={() => onDeleteHistory(item.id)}
                      className="min-w-[36px] min-h-[36px] rounded-xl text-[#786357] hover:text-[#c97a4b] hover:bg-[#f3eadc] inline-flex items-center justify-center shrink-0 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* RIGHT COLUMN: 3 Structured Diagnostic Cards + Shadowing Practice */}
      <div className="lg:col-span-7 space-y-4">
        {!currentResult ? (
          <section className="rounded-3xl bg-[#f3eadc]/70 border border-[#e5d9c8] p-8 text-center space-y-3">
            <div className="flex justify-center">
              <OtterMascot mood="idle" size="lg" />
            </div>
            <h3 className="font-display text-lg font-bold text-[#3d2c24]">
              把不確定的句子交給小水獺吧
            </h3>
            <p className="text-sm text-[#786357] max-w-md mx-auto leading-relaxed">
              無論是打字還是直接唸出來，都會為你整理出「文法零錯誤版」、「更自然道地升級版」與「溫柔白話解析」，並能立刻跟著唸一遍！
            </p>
          </section>
        ) : (
          <>
            {/* Card 1: Grammar Spotless Fix */}
            <article className="rounded-3xl bg-white border border-[#e5d9c8] p-5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#5e8b73]">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>01. 文法零錯誤修正版</span>
                  </div>
                  <div className="text-xs text-[#786357]">保留你的原意，精準修正文法與語病</div>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap justify-end">
                  {renderAudioBtn(
                    currentResult.correctedText,
                    currentResult.language,
                    `clinic-fix-${currentResult.id}`,
                    false
                  )}
                  {renderAudioBtn(
                    currentResult.correctedText,
                    currentResult.language,
                    `clinic-fix-slow-${currentResult.id}`,
                    true
                  )}
                  <button
                    type="button"
                    aria-label={
                      isPhraseSaved(currentResult.correctedText) ? '已收藏修正版' : '收藏修正版至好句本'
                    }
                    onClick={() =>
                      onToggleSavePhrase({
                        language: currentResult.language,
                        phrase: currentResult.correctedText,
                        furigana: currentResult.correctedFurigana,
                        original: currentResult.inputText,
                        noteZh: currentResult.explanationZh,
                        source: 'clinic',
                      })
                    }
                    className={`min-w-[40px] min-h-[40px] rounded-xl inline-flex items-center justify-center transition-colors ${
                      isPhraseSaved(currentResult.correctedText)
                        ? 'bg-[#5e8b73] text-white'
                        : 'bg-[#f3eadc] text-[#786357] hover:text-[#3d2c24]'
                    }`}
                  >
                    {isPhraseSaved(currentResult.correctedText) ? (
                      <BookmarkCheck className="w-4 h-4" />
                    ) : (
                      <Bookmark className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="text-lg sm:text-xl leading-[1.75] font-medium text-[#3d2c24]">
                {currentResult.language === 'ja' ? (
                  <FuriganaText
                    text={currentResult.correctedText}
                    segments={currentResult.correctedFurigana}
                    showFurigana={showFurigana}
                  />
                ) : (
                  currentResult.correctedText
                )}
              </div>
            </article>

            {/* Card 2: Native / Band 7.5+ Upgrade */}
            <article className="rounded-3xl bg-[#f3eadc] border border-[#e5d9c8] p-5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#4a7c8c]">
                    <Sparkles className="w-4 h-4" />
                    <span>02. 更自然道地升級版</span>
                  </div>
                  <div className="text-xs text-[#786357]">
                    {currentResult.language === 'en'
                      ? '更貼近美式母語者與雅思 Band 7.5+ 自然口吻'
                      : '日本大學生日常聊天真正會講的自然說法'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap justify-end">
                  {renderAudioBtn(
                    currentResult.upgradedText,
                    currentResult.language,
                    `clinic-upg-${currentResult.id}`,
                    false
                  )}
                  {renderAudioBtn(
                    currentResult.upgradedText,
                    currentResult.language,
                    `clinic-upg-slow-${currentResult.id}`,
                    true
                  )}
                  <button
                    type="button"
                    aria-label={
                      isPhraseSaved(currentResult.upgradedText) ? '已收藏升級版' : '收藏升級版至好句本'
                    }
                    onClick={() =>
                      onToggleSavePhrase({
                        language: currentResult.language,
                        phrase: currentResult.upgradedText,
                        furigana: currentResult.upgradedFurigana,
                        original: currentResult.inputText,
                        noteZh: currentResult.explanationZh,
                        source: 'clinic',
                      })
                    }
                    className={`min-w-[40px] min-h-[40px] rounded-xl inline-flex items-center justify-center transition-colors ${
                      isPhraseSaved(currentResult.upgradedText)
                        ? 'bg-[#5e8b73] text-white'
                        : 'bg-white text-[#786357] hover:text-[#3d2c24] border border-[#e5d9c8]'
                    }`}
                  >
                    {isPhraseSaved(currentResult.upgradedText) ? (
                      <BookmarkCheck className="w-4 h-4" />
                    ) : (
                      <Bookmark className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="text-lg sm:text-xl leading-[1.75] font-semibold text-[#3d2c24]">
                {currentResult.language === 'ja' ? (
                  <FuriganaText
                    text={currentResult.upgradedText}
                    segments={currentResult.upgradedFurigana}
                    showFurigana={showFurigana}
                  />
                ) : (
                  currentResult.upgradedText
                )}
              </div>
            </article>

            {/* Card 3: Gentle Taiwanese Explanation + Shadowing Practice */}
            <article className="rounded-3xl bg-white border border-[#e5d9c8] p-5 space-y-4">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#c97a4b]">03. 溫柔白話解析</div>
                <p className="text-[15px] leading-relaxed text-[#3d2c24]">
                  {currentResult.explanationZh}
                </p>

                {currentResult.keyPoints && currentResult.keyPoints.length > 0 && (
                  <ul className="space-y-2 pt-2">
                    {currentResult.keyPoints.map((kp, i) => (
                      <li
                        key={i}
                        className="text-sm text-[#3d2c24] bg-[#fcfaf5] border border-[#efe5d7] rounded-2xl px-3.5 py-2.5 leading-relaxed"
                      >
                        <span className="font-semibold text-[#4a7c8c]">{kp.label}：</span>
                        <span>{kp.tip}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Shadowing Practice ("跟著唸一遍") */}
              <div className="pt-4 border-t border-[#efe5d7] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-[#3d2c24]">跟著唸一遍（現學現講）</div>
                    <div className="text-xs text-[#786357]">
                      先聽一次自然發音，再按下按鈕唸出句子比對準確度
                    </div>
                  </div>
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-[#f3eadc]">
                    <button
                      type="button"
                      onClick={() => setShadowTarget('upgraded')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                        shadowTarget === 'upgraded'
                          ? 'bg-white text-[#3d2c24] shadow-xs'
                          : 'text-[#786357]'
                      }`}
                    >
                      練升級版
                    </button>
                    <button
                      type="button"
                      onClick={() => setShadowTarget('corrected')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                        shadowTarget === 'corrected'
                          ? 'bg-white text-[#3d2c24] shadow-xs'
                          : 'text-[#786357]'
                      }`}
                    >
                      練修正版
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={isTranscribing}
                    onClick={() => (isShadowListening ? onStopVoice() : onStartShadowVoice())}
                    className={`min-h-[46px] px-5 rounded-2xl text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
                      isShadowListening
                        ? 'bg-[#c97a4b] text-white'
                        : 'bg-[#5e8b73] text-white hover:bg-[#48705b]'
                    }`}
                  >
                    {isTranscribing && voiceTarget === 'clinic_shadow' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>辨識跟讀中...</span>
                      </>
                    ) : isShadowListening ? (
                      <>
                        <Square className="w-3.5 h-3.5 fill-current" />
                        <span>停止並比對</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-4 h-4" />
                        <span>跟著唸一遍</span>
                      </>
                    )}
                  </button>

                  {isShadowListening && interimText && (
                    <span className="text-xs text-[#786357] italic truncate max-w-full">
                      「{interimText}」
                    </span>
                  )}
                </div>

                {shadowResult && (
                  <div className="rounded-2xl bg-[#fcfaf5] border border-[#e5d9c8] p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <OtterMascot
                          mood={shadowResult.score >= 75 ? 'celebrate' : 'idle'}
                          size="sm"
                        />
                        <div>
                          <div className="text-sm font-bold text-[#3d2c24]">
                            {shadowResult.score >= 85
                              ? '太順口了！小水獺幫你拍拍手！'
                              : shadowResult.score >= 65
                                ? '唸得很棒，再多順一次就超自然！'
                                : '很勇敢開口！可以先點慢速聽再唸一次～'}
                          </div>
                          <div className="text-xs text-[#786357]">
                            系統聽到：「{shadowSpokenText}」
                          </div>
                        </div>
                      </div>
                      <div className="font-mono-num text-xl font-bold text-[#5e8b73] shrink-0">
                        {shadowResult.score}%
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-x-1.5 gap-y-1 text-sm leading-relaxed pt-1">
                      {shadowResult.tokens.map((tk, i) => (
                        <span
                          key={i}
                          className={
                            tk.matched
                              ? 'text-[#3d2c24] font-medium underline decoration-[#5e8b73]/70 decoration-2 underline-offset-4'
                              : 'text-[#c97a4b] font-medium'
                          }
                        >
                          {tk.token}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </article>
          </>
        )}
      </div>
    </div>
  );
}
