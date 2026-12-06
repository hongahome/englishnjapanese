import { useState } from 'react';
import {
  Award,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Compass,
  Loader2,
  MessageSquare,
  PenLine,
  Send,
  Sparkles,
  Square,
  Turtle,
  Volume2,
} from 'lucide-react';
import { FuriganaText } from './FuriganaText';
import { IeltsReportCard } from './IeltsReportCard';
import { OtterMascot } from './OtterMascot';
import { Part2TimerCard } from './Part2TimerCard';
import {
  EN_INTEREST_TOPICS,
  IELTS_PART_OPTIONS,
  JA_ROLEPLAY_SCENARIOS,
  JA_TOPICS,
  type ChatMessage,
  type EnSubMode,
  type FuriganaSegment,
  type IeltsPart,
  type IeltsSummaryReport,
  type JaPoliteness,
  type JaRoleplayScenario,
  type JaSubMode,
  type Language,
  type OtterMood,
} from '../types';
import type { PlaybackStatus } from '../hooks/useVoicePlayer';

interface SpeakingRoomProps {
  language: Language;
  enSubMode: EnSubMode;
  onEnSubModeChange: (mode: EnSubMode) => void;
  jaSubMode: JaSubMode;
  onJaSubModeChange: (mode: JaSubMode) => void;
  jaPoliteness: JaPoliteness;
  onJaPolitenessChange: (tone: JaPoliteness) => void;
  activeIeltsPart: IeltsPart;
  activeRoleplay: JaRoleplayScenario | null;
  showTranslation: boolean;
  showFurigana: boolean;
  messages: ChatMessage[];
  activeTopicLabel: string;
  isLoadingAi: boolean;
  otterMood: OtterMood;
  playbackStatus: PlaybackStatus;
  activeClipId: string | null;
  speechRate: number;
  onSpeak: (text: string, lang: Language, options?: { rate?: number; clipId?: string }) => void;
  onStopSpeak: () => void;
  onStartIeltsPart: (part: IeltsPart) => void;
  onStartTopic: (topicPrompt: string, displayLabel: string) => void;
  onStartRoleplay: (scenario: JaRoleplayScenario) => void;
  onQuickHintSelect: (hint: string) => void;
  // Cross-room & phrasebook integration
  onSendMessageToClinic: (text: string) => void;
  isPhraseSaved: (phrase: string) => boolean;
  onToggleSavePhrase: (payload: {
    language: Language;
    phrase: string;
    furigana?: FuriganaSegment[];
    original?: string;
    noteZh: string;
    source: 'ielts' | 'clinic' | 'roleplay';
  }) => void;
  // IELTS Summary Report
  ieltsReport: IeltsSummaryReport | null;
  isGeneratingReport: boolean;
  onGenerateIeltsReport: () => void;
  onCloseIeltsReport: () => void;
  // Part 2 integration
  isListening: boolean;
  onStartVoice: () => void;
  onStopVoice: () => void;
  part2Draft: string;
  onPart2DraftChange: (text: string) => void;
  onSubmitPart2Monologue: (text: string) => void;
}

export function SpeakingRoom({
  language,
  enSubMode,
  onEnSubModeChange,
  jaSubMode,
  onJaSubModeChange,
  jaPoliteness,
  onJaPolitenessChange,
  activeIeltsPart,
  activeRoleplay,
  showTranslation,
  showFurigana,
  messages,
  activeTopicLabel,
  isLoadingAi,
  otterMood,
  playbackStatus,
  activeClipId,
  speechRate,
  onSpeak,
  onStopSpeak,
  onStartIeltsPart,
  onStartTopic,
  onStartRoleplay,
  onQuickHintSelect,
  onSendMessageToClinic,
  isPhraseSaved,
  onToggleSavePhrase,
  ieltsReport,
  isGeneratingReport,
  onGenerateIeltsReport,
  onCloseIeltsReport,
  isListening,
  onStartVoice,
  onStopVoice,
  part2Draft,
  onPart2DraftChange,
  onSubmitPart2Monologue,
}: SpeakingRoomProps) {
  const [customTopic, setCustomTopic] = useState('');

  const latestAssistant = [...messages].reverse().find((m) => m.role === 'assistant') || null;
  const activeCueCard = [...messages].reverse().find((m) => m.cueCard)?.cueCard || null;
  const userMessageCount = messages.filter((m) => m.role === 'user').length;

  const handleCustomTopicSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customTopic.trim();
    if (!trimmed || isLoadingAi) return;
    onStartTopic(trimmed, trimmed);
    setCustomTopic('');
  };

  const renderPlayButton = (
    text: string,
    clipId: string,
    label: string,
    slow = false,
    compact = false
  ) => {
    const isThisActive = activeClipId === clipId && playbackStatus !== 'idle';
    const isThisLoading = activeClipId === clipId && playbackStatus === 'loading';
    return (
      <button
        type="button"
        onClick={() => {
          if (isThisActive) {
            onStopSpeak();
          } else {
            onSpeak(text, language, {
              rate: slow ? 0.75 : speechRate,
              clipId,
            });
          }
        }}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl font-medium transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'min-h-[38px] px-2.5 text-xs' : 'min-h-[44px] px-3.5 text-sm'
        } ${
          isThisActive
            ? 'bg-[#c97a4b] text-white'
            : slow
              ? 'bg-[#f3eadc] text-[#3d2c24] hover:bg-[#eadcc8]'
              : 'bg-[#4a7c8c] text-white hover:bg-[#386270]'
        }`}
      >
        {isThisLoading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : isThisActive ? (
          <Square className="w-3.5 h-3.5 fill-current" />
        ) : slow ? (
          <Turtle className="w-4 h-4" />
        ) : (
          <Volume2 className="w-4 h-4" />
        )}
        <span>{isThisActive ? '停止' : label}</span>
      </button>
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* LEFT / PRIMARY COLUMN: Mode selector + TV Subtitle Stage + Report + Part 2 Cue Card */}
      <div className="lg:col-span-7 space-y-4">
        {/* Sub-mode & Topic Control Panel */}
        <section className="rounded-3xl bg-[#f3eadc] border border-[#e5d9c8] p-4 space-y-3.5">
          {language === 'en' ? (
            <>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#e9decb]">
                <button
                  type="button"
                  onClick={() => onEnSubModeChange('ielts')}
                  className={`min-h-[42px] rounded-xl text-sm font-semibold transition-all whitespace-nowrap ${
                    enSubMode === 'ielts'
                      ? 'bg-[#fcfaf5] text-[#3d2c24] shadow-xs'
                      : 'text-[#786357] hover:text-[#3d2c24]'
                  }`}
                >
                  雅思口說實戰
                </button>
                <button
                  type="button"
                  onClick={() => onEnSubModeChange('interest')}
                  className={`min-h-[42px] rounded-xl text-sm font-semibold transition-all whitespace-nowrap ${
                    enSubMode === 'interest'
                      ? 'bg-[#fcfaf5] text-[#3d2c24] shadow-xs'
                      : 'text-[#786357] hover:text-[#3d2c24]'
                  }`}
                >
                  喜好主題自由聊
                </button>
              </div>

              {enSubMode === 'ielts' ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {IELTS_PART_OPTIONS.map((opt) => {
                    const active = activeIeltsPart === opt.id && messages.length > 0;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={isLoadingAi}
                        onClick={() => onStartIeltsPart(opt.id)}
                        className={`min-h-[48px] px-3 py-2 rounded-2xl text-left border transition-colors disabled:opacity-50 ${
                          active
                            ? 'bg-[#4a7c8c] border-[#4a7c8c] text-white'
                            : 'bg-[#fcfaf5] border-[#e5d9c8] text-[#3d2c24] hover:border-[#4a7c8c]/60'
                        }`}
                      >
                        <div className="text-xs font-bold leading-tight">{opt.label}</div>
                        <div
                          className={`text-[11px] mt-0.5 truncate ${
                            active ? 'text-white/85' : 'text-[#786357]'
                          }`}
                        >
                          {opt.sub}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap gap-2">
                    {EN_INTEREST_TOPICS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        disabled={isLoadingAi}
                        onClick={() => onStartTopic(t.promptTopic, t.label)}
                        className={`min-h-[40px] px-3.5 rounded-xl text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap disabled:opacity-50 ${
                          activeTopicLabel === t.label
                            ? 'bg-[#4a7c8c] border-[#4a7c8c] text-white'
                            : 'bg-[#fcfaf5] border-[#e5d9c8] text-[#3d2c24] hover:border-[#4a7c8c]/60'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <form onSubmit={handleCustomTopicSubmit} className="flex gap-2">
                    <input
                      type="text"
                      value={customTopic}
                      onChange={(e) => setCustomTopic(e.target.value)}
                      placeholder="輸入任何想聊的話題，由小水獺先破冰..."
                      className="flex-1 min-w-0 min-h-[44px] rounded-xl bg-[#fcfaf5] border border-[#e5d9c8] px-3.5 text-sm text-[#3d2c24] placeholder:text-[#786357]/75 focus:outline-none focus:ring-2 focus:ring-[#4a7c8c]/35"
                    />
                    <button
                      type="submit"
                      disabled={!customTopic.trim() || isLoadingAi}
                      className="min-h-[44px] px-4 rounded-xl bg-[#4a7c8c] text-white text-sm font-medium hover:bg-[#386270] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>開聊</span>
                    </button>
                  </form>
                </div>
              )}
            </>
          ) : (
            <>
              {/* Japanese Sub-mode (Topic Chat vs Travel/Anime Roleplay) + Politeness Tone */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#e9decb]">
                <button
                  type="button"
                  onClick={() => onJaSubModeChange('topic')}
                  className={`min-h-[40px] rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap px-2 ${
                    jaSubMode === 'topic'
                      ? 'bg-[#fcfaf5] text-[#3d2c24] shadow-xs'
                      : 'text-[#786357] hover:text-[#3d2c24]'
                  }`}
                >
                  自由主題聊天
                </button>
                <button
                  type="button"
                  onClick={() => onJaSubModeChange('roleplay')}
                  className={`min-h-[40px] rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap px-2 inline-flex items-center justify-center gap-1.5 ${
                    jaSubMode === 'roleplay'
                      ? 'bg-[#fcfaf5] text-[#3d2c24] shadow-xs'
                      : 'text-[#786357] hover:text-[#3d2c24]'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>真實情境小劇場</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#efe5d5]">
                <button
                  type="button"
                  onClick={() => onJaPolitenessChange('polite')}
                  className={`min-h-[38px] rounded-xl text-xs font-semibold transition-all whitespace-nowrap px-2 ${
                    jaPoliteness === 'polite'
                      ? 'bg-white text-[#5e8b73] shadow-xs'
                      : 'text-[#786357] hover:text-[#3d2c24]'
                  }`}
                >
                  親切禮貌體（です・ます）
                </button>
                <button
                  type="button"
                  onClick={() => onJaPolitenessChange('casual')}
                  className={`min-h-[38px] rounded-xl text-xs font-semibold transition-all whitespace-nowrap px-2 ${
                    jaPoliteness === 'casual'
                      ? 'bg-white text-[#5e8b73] shadow-xs'
                      : 'text-[#786357] hover:text-[#3d2c24]'
                  }`}
                >
                  同齡朋友常體（タメ口）
                </button>
              </div>

              {jaSubMode === 'topic' ? (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap gap-2">
                    {JA_TOPICS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        disabled={isLoadingAi}
                        onClick={() => onStartTopic(t.promptTopic, t.label)}
                        className={`min-h-[40px] px-3.5 rounded-xl text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap disabled:opacity-50 ${
                          activeTopicLabel === t.label && !activeRoleplay
                            ? 'bg-[#5e8b73] border-[#5e8b73] text-white'
                            : 'bg-[#fcfaf5] border-[#e5d9c8] text-[#3d2c24] hover:border-[#5e8b73]/60'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <form onSubmit={handleCustomTopicSubmit} className="flex gap-2">
                    <input
                      type="text"
                      value={customTopic}
                      onChange={(e) => setCustomTopic(e.target.value)}
                      placeholder="輸入想聊的日文話題（例：京都咖啡廳、新番心得）..."
                      className="flex-1 min-w-0 min-h-[44px] rounded-xl bg-[#fcfaf5] border border-[#e5d9c8] px-3.5 text-sm text-[#3d2c24] placeholder:text-[#786357]/75 focus:outline-none focus:ring-2 focus:ring-[#5e8b73]/35"
                    />
                    <button
                      type="submit"
                      disabled={!customTopic.trim() || isLoadingAi}
                      className="min-h-[44px] px-4 rounded-xl bg-[#5e8b73] text-white text-sm font-medium hover:bg-[#48705b] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>開聊</span>
                    </button>
                  </form>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {JA_ROLEPLAY_SCENARIOS.map((sc) => {
                    const active = activeRoleplay?.id === sc.id;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        disabled={isLoadingAi}
                        onClick={() => onStartRoleplay(sc)}
                        className={`rounded-2xl p-3 text-left border transition-colors disabled:opacity-50 space-y-1 ${
                          active
                            ? 'bg-[#5e8b73] border-[#5e8b73] text-white'
                            : 'bg-[#fcfaf5] border-[#e5d9c8] text-[#3d2c24] hover:border-[#5e8b73]/65'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold leading-snug">{sc.title}</span>
                          <span
                            className={`text-[11px] shrink-0 ${
                              active ? 'text-white/85' : 'text-[#786357]'
                            }`}
                          >
                            {sc.recommendedTone === 'casual' ? 'タメ口' : 'です・ます'}
                          </span>
                        </div>
                        <p
                          className={`text-xs leading-relaxed line-clamp-2 ${
                            active ? 'text-white/90' : 'text-[#786357]'
                          }`}
                        >
                          任務：{sc.missionZh}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>

        {/* TV-GRADE LARGE BILINGUAL SUBTITLE STAGE (Focal Anchor) */}
        <section
          aria-live="polite"
          className="rounded-3xl bg-white border border-[#e5d9c8] p-5 sm:p-6 shadow-[0_6px_24px_rgba(61,44,36,0.05)] space-y-5"
        >
          {/* Otter companion + clean unboxed context metadata */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <OtterMascot mood={otterMood} size="md" />
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#3d2c24] truncate">
                  {language === 'en'
                    ? enSubMode === 'ielts'
                      ? '小水獺雅思考官'
                      : '小水獺美語旅伴'
                    : activeRoleplay
                      ? `${activeRoleplay.title} · ${activeRoleplay.roleZh}`
                      : jaPoliteness === 'casual'
                        ? 'カワウソ友達（タメ口）'
                        : 'カワウソ先輩（です・ます）'}
                </div>
                <div className="flex items-center gap-1.5 text-xs text-[#786357] truncate">
                  <span>{activeTopicLabel || '點上方題型或主題開始'}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isLoadingAi
                      ? '正在構思自然回覆...'
                      : playbackStatus === 'playing'
                        ? '語音朗讀中'
                        : isListening
                          ? '正在專心聽你說'
                          : '準備好陪你開口'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Japanese Roleplay Mission Progress Bar */}
          {language === 'ja' && activeRoleplay && (
            <div className="rounded-2xl bg-[#f8f2e7] border border-[#e8decf] px-4 py-3 space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#5e8b73]">
                  情境任務 · {activeRoleplay.settingZh}
                </span>
                {latestAssistant?.missionDone && (
                  <span className="inline-flex items-center gap-1 font-bold text-[#5e8b73]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>任務達成！</span>
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-[13px] text-[#3d2c24] leading-relaxed">
                {activeRoleplay.missionZh}
              </p>
              {latestAssistant?.missionTipZh && (
                <p className="text-xs text-[#786357] pt-1 border-t border-[#ece1d1]">
                  小水獺提示：{latestAssistant.missionTipZh}
                </p>
              )}
            </div>
          )}

          {/* Subtitle Body */}
          {isLoadingAi && !latestAssistant ? (
            <div className="py-6 space-y-3">
              <div className="h-5 w-11/12 rounded-lg bg-[#f3eadc] animate-pulse" />
              <div className="h-5 w-4/5 rounded-lg bg-[#f3eadc] animate-pulse" />
              <div className="h-4 w-2/3 rounded-lg bg-[#f8f2e7] animate-pulse" />
            </div>
          ) : latestAssistant ? (
            <div className="space-y-4">
              <div className="text-[1.28rem] sm:text-[1.45rem] leading-[1.78] font-medium text-[#3d2c24] tracking-[0.005em]">
                {language === 'ja' ? (
                  <FuriganaText
                    text={latestAssistant.text}
                    segments={latestAssistant.furigana}
                    showFurigana={showFurigana}
                  />
                ) : (
                  latestAssistant.text
                )}
              </div>

              {showTranslation && latestAssistant.translationZh && (
                <p className="text-[15px] leading-relaxed text-[#786357] pt-3 border-t border-[#f0e6d8]">
                  {latestAssistant.translationZh}
                </p>
              )}

              {/* Replay, Slow Replay, & Quick Bookmark for Roleplay */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {renderPlayButton(
                  latestAssistant.text,
                  `stage-normal-${latestAssistant.id}`,
                  '再聽一次',
                  false
                )}
                {renderPlayButton(
                  latestAssistant.text,
                  `stage-slow-${latestAssistant.id}`,
                  '慢速重聽',
                  true
                )}
                {language === 'ja' && (
                  <button
                    type="button"
                    onClick={() =>
                      onToggleSavePhrase({
                        language: 'ja',
                        phrase: latestAssistant.text,
                        furigana: latestAssistant.furigana,
                        noteZh: latestAssistant.translationZh || activeTopicLabel || '日文自然口說句',
                        source: activeRoleplay ? 'roleplay' : 'clinic',
                      })
                    }
                    className={`min-h-[44px] px-3.5 rounded-xl text-sm font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      isPhraseSaved(latestAssistant.text)
                        ? 'bg-[#5e8b73] text-white'
                        : 'bg-[#f3eadc] text-[#3d2c24] hover:bg-[#eadcc8]'
                    }`}
                  >
                    {isPhraseSaved(latestAssistant.text) ? (
                      <BookmarkCheck className="w-4 h-4" />
                    ) : (
                      <Bookmark className="w-4 h-4" />
                    )}
                    <span>{isPhraseSaved(latestAssistant.text) ? '已收藏' : '收藏這句'}</span>
                  </button>
                )}
                {isLoadingAi && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#786357] ml-1">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>小水獺回覆中...</span>
                  </span>
                )}
              </div>

              {/* IELTS Band 7.0+ Paraphrase / Collocations block */}
              {language === 'en' &&
                enSubMode === 'ielts' &&
                latestAssistant.ieltsUpgrades &&
                latestAssistant.ieltsUpgrades.length > 0 && (
                  <div className="pt-4 border-t border-[#efe5d7] space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#4a7c8c]">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>雅思高分道地替換說法（Band 7.0+ Paraphrase &amp; Collocations）</span>
                    </div>
                    <div className="space-y-2.5">
                      {latestAssistant.ieltsUpgrades.map((item, idx) => {
                        const saved = isPhraseSaved(item.upgrade);
                        return (
                          <div
                            key={idx}
                            className="rounded-2xl bg-[#fcfaf5] border border-[#eee3d4] p-3 flex items-start justify-between gap-2.5"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="text-xs text-[#786357]">{item.original}</div>
                              <div className="text-sm font-semibold text-[#3d2c24] leading-snug">
                                {item.upgrade}
                              </div>
                              <div className="text-xs text-[#786357] leading-relaxed">
                                {item.note}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {renderPlayButton(
                                item.upgrade,
                                `upgrade-${latestAssistant.id}-${idx}`,
                                '聽',
                                false,
                                true
                              )}
                              <button
                                type="button"
                                aria-label={saved ? '已收藏至口袋好句本' : '收藏至口袋好句本'}
                                onClick={() =>
                                  onToggleSavePhrase({
                                    language: 'en',
                                    phrase: item.upgrade,
                                    original: item.original,
                                    noteZh: item.note,
                                    source: 'ielts',
                                  })
                                }
                                className={`min-w-[38px] min-h-[38px] rounded-xl inline-flex items-center justify-center transition-colors ${
                                  saved
                                    ? 'bg-[#5e8b73] text-white'
                                    : 'bg-[#f3eadc] text-[#786357] hover:text-[#3d2c24]'
                                }`}
                              >
                                {saved ? (
                                  <BookmarkCheck className="w-4 h-4" />
                                ) : (
                                  <Bookmark className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

              {/* Quick starter hints */}
              {latestAssistant.quickHints && latestAssistant.quickHints.length > 0 && (
                <div className="pt-3 border-t border-[#f0e6d8] space-y-2">
                  <div className="text-xs text-[#786357]">想不到怎麼開頭？點一句直接帶入或照著唸：</div>
                  <div className="flex flex-wrap gap-1.5">
                    {latestAssistant.quickHints.map((hint, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => onQuickHintSelect(hint)}
                        className="text-left text-xs px-3 py-2 rounded-xl bg-[#f8f2e7] hover:bg-[#efe3d1] text-[#3d2c24] transition-colors leading-snug"
                      >
                        {hint}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="py-4 space-y-3">
              <p className="font-display text-lg font-semibold text-[#3d2c24] leading-snug">
                {language === 'en'
                  ? 'Hi Shirley! 今天想練雅思口說，還是聊聊 Taylor Swift 與畫畫？'
                  : jaSubMode === 'roleplay'
                    ? '選一個日本自由行或動漫情境，馬上進入真實對話小劇場！'
                    : 'Shirley、おはよう！今日は旅行やアニメの話をゆっくり話そうか？'}
              </p>
              <p className="text-sm text-[#786357] leading-relaxed">
                點上方任一考題、興趣主題或日文情境，小水獺會先用自然外語開口破冰，字幕與中文翻譯都能隨時切換。
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  disabled={isLoadingAi}
                  onClick={() => {
                    if (language === 'en' && enSubMode === 'ielts') {
                      onStartIeltsPart('part1');
                    } else if (language === 'en') {
                      onStartTopic(EN_INTEREST_TOPICS[0].promptTopic, EN_INTEREST_TOPICS[0].label);
                    } else if (jaSubMode === 'roleplay') {
                      onStartRoleplay(JA_ROLEPLAY_SCENARIOS[0]);
                    } else {
                      onStartTopic(JA_TOPICS[0].promptTopic, JA_TOPICS[0].label);
                    }
                  }}
                  className={`min-h-[44px] px-4 rounded-xl text-white text-sm font-medium transition-colors inline-flex items-center gap-2 ${
                    language === 'ja'
                      ? 'bg-[#5e8b73] hover:bg-[#48705b]'
                      : 'bg-[#4a7c8c] hover:bg-[#386270]'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {language === 'en' && enSubMode === 'ielts'
                      ? '立刻開始 Part 1 暖身'
                      : language === 'ja' && jaSubMode === 'roleplay'
                        ? '從「下北澤咖啡廳點單」開始'
                        : '讓小水獺先開口破冰'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* IELTS 4-Dimension Summary Report */}
        {language === 'en' && enSubMode === 'ielts' && ieltsReport && (
          <IeltsReportCard
            report={ieltsReport}
            onClose={onCloseIeltsReport}
            onSpeak={onSpeak}
            speechRate={speechRate}
            isPhraseSaved={isPhraseSaved}
            onToggleSavePhrase={onToggleSavePhrase}
          />
        )}

        {/* IELTS Part 2 Dual Countdown Cue Card */}
        {language === 'en' && enSubMode === 'ielts' && activeCueCard && (
          <Part2TimerCard
            cueCard={activeCueCard}
            isListening={isListening}
            onStartVoice={onStartVoice}
            onStopVoice={onStopVoice}
            draftTranscript={part2Draft}
            onDraftChange={onPart2DraftChange}
            onSubmitMonologue={onSubmitPart2Monologue}
            isSubmitting={isLoadingAi}
          />
        )}
      </div>

      {/* RIGHT / SECONDARY COLUMN: Conversation Journal Log + IELTS Summary Trigger */}
      <div className="lg:col-span-5 space-y-4">
        <section className="rounded-3xl bg-[#f8f2e7] border border-[#e5d9c8] p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#3d2c24]">
              <MessageSquare className="w-4 h-4 text-[#786357]" />
              <span>本次對話手帳</span>
            </div>
            <span className="text-xs text-[#786357] font-mono-num">{messages.length} 則紀錄</span>
          </div>

          {/* IELTS 4-Dimension Summary Trigger (visible once Shirley has spoken in IELTS mode) */}
          {language === 'en' && enSubMode === 'ielts' && userMessageCount >= 1 && (
            <button
              type="button"
              disabled={isGeneratingReport || isLoadingAi}
              onClick={onGenerateIeltsReport}
              className="w-full min-h-[44px] px-4 rounded-2xl bg-white border border-[#dfd1be] text-[#3d2c24] hover:border-[#4a7c8c] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {isGeneratingReport ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#4a7c8c]" />
                  <span>正在整理四維度口說小結...</span>
                </>
              ) : (
                <>
                  <Award className="w-4 h-4 text-[#c97a4b]" />
                  <span>產生本次雅思四維度口說小結</span>
                </>
              )}
            </button>
          )}

          {messages.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#786357] leading-relaxed">
              開始練習後，每一輪英文或日文對話都會整齊收錄在這裡，隨時可以重聽發音或把自己的句子一鍵送進精修室。
            </div>
          ) : (
            <div className="space-y-3 max-h-[52vh] lg:max-h-[62vh] overflow-y-auto pr-1">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <article
                    key={msg.id}
                    className={`rounded-2xl p-3.5 space-y-2 ${
                      isUser
                        ? 'bg-[#4a7c8c] text-white ml-6'
                        : 'bg-white border border-[#e8decf] text-[#3d2c24] mr-3'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className={isUser ? 'text-white/85' : 'text-[#786357]'}>
                        {isUser ? 'Shirley' : '小水獺私教'}
                      </span>
                      {isUser ? (
                        <button
                          type="button"
                          onClick={() => onSendMessageToClinic(msg.text)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/15 hover:bg-white/25 text-white font-medium transition-colors"
                        >
                          <PenLine className="w-3 h-3" />
                          <span>送去精修</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onSpeak(msg.text, language, {
                              rate: speechRate,
                              clipId: `log-${msg.id}`,
                            })
                          }
                          className="inline-flex items-center gap-1 text-[#4a7c8c] font-medium hover:underline"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>重聽</span>
                        </button>
                      )}
                    </div>

                    <div className="text-sm leading-[1.68]">
                      {!isUser && language === 'ja' ? (
                        <FuriganaText
                          text={msg.text}
                          segments={msg.furigana}
                          showFurigana={showFurigana}
                        />
                      ) : (
                        msg.text
                      )}
                    </div>

                    {!isUser && showTranslation && msg.translationZh && (
                      <div className="text-xs text-[#786357] pt-2 border-t border-[#f2e9dc] leading-relaxed">
                        {msg.translationZh}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
