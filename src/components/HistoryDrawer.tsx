import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  Layers,
  List,
  LogIn,
  LogOut,
  MessageSquare,
  Play,
  Plus,
  Square,
  Trash2,
  Turtle,
  Volume2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { FuriganaText } from './FuriganaText';
import type { PlaybackStatus } from '../hooks/useVoicePlayer';
import type { Language, PracticeSession, SavedPhrase } from '../types';

interface HistoryDrawerProps {
  open: boolean;
  initialTab?: 'sessions' | 'phrases';
  onClose: () => void;
  user: User | null;
  authLoading: boolean;
  syncError: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  sessions: PracticeSession[];
  activeSessionId: string | null;
  onSelectSession: (session: PracticeSession) => void;
  onNewSession: () => void;
  onDeleteSession: (sessionId: string) => void;
  // Pocket phrasebook
  phrases: SavedPhrase[];
  onDeletePhrase: (phraseId: string) => void;
  showFurigana: boolean;
  speechRate: number;
  playbackStatus: PlaybackStatus;
  onSpeak: (text: string, lang: Language, options?: { rate?: number; clipId?: string }) => void;
  onStopSpeak: () => void;
}

export function HistoryDrawer({
  open,
  initialTab = 'sessions',
  onClose,
  user,
  authLoading,
  syncError,
  onSignIn,
  onSignOut,
  sessions,
  activeSessionId,
  onSelectSession,
  onNewSession,
  onDeleteSession,
  phrases,
  onDeletePhrase,
  showFurigana,
  speechRate,
  playbackStatus,
  onSpeak,
  onStopSpeak,
}: HistoryDrawerProps) {
  const [drawerTab, setDrawerTab] = useState<'sessions' | 'phrases'>(initialTab);
  const [langFilter, setLangFilter] = useState<'all' | Language>('all');
  const [viewMode, setViewMode] = useState<'list' | 'flashcard'>('list');
  const [cardIndex, setCardIndex] = useState(0);
  const [showCardNote, setShowCardNote] = useState(true);
  const [autoPlayLoop, setAutoPlayLoop] = useState(false);

  const loopTimerRef = useRef<number | null>(null);
  const wasPlayingRef = useRef(false);

  useEffect(() => {
    if (open) {
      setDrawerTab(initialTab);
    } else {
      setAutoPlayLoop(false);
    }
  }, [initialTab, open]);

  const filteredPhrases = useMemo(() => {
    if (langFilter === 'all') return phrases;
    return phrases.filter((p) => p.language === langFilter);
  }, [langFilter, phrases]);

  const safeIndex = filteredPhrases.length > 0 ? cardIndex % filteredPhrases.length : 0;
  const activeCard = filteredPhrases[safeIndex] || null;

  // Commute hands-free flashcard auto-play loop
  useEffect(() => {
    if (!open || !autoPlayLoop || viewMode !== 'flashcard' || filteredPhrases.length === 0) {
      if (loopTimerRef.current !== null) {
        window.clearTimeout(loopTimerRef.current);
        loopTimerRef.current = null;
      }
      wasPlayingRef.current = false;
      return;
    }

    if (playbackStatus === 'playing') {
      wasPlayingRef.current = true;
      return;
    }

    if (playbackStatus === 'idle' && wasPlayingRef.current) {
      wasPlayingRef.current = false;
      loopTimerRef.current = window.setTimeout(() => {
        const nextIdx = (safeIndex + 1) % filteredPhrases.length;
        setCardIndex(nextIdx);
        const nextCard = filteredPhrases[nextIdx];
        if (nextCard) {
          onSpeak(nextCard.phrase, nextCard.language, {
            rate: speechRate,
            clipId: `flash-${nextCard.id}`,
          });
        }
      }, 1100);
    }

    return () => {
      if (loopTimerRef.current !== null) {
        window.clearTimeout(loopTimerRef.current);
        loopTimerRef.current = null;
      }
    };
  }, [autoPlayLoop, filteredPhrases, onSpeak, open, playbackStatus, safeIndex, speechRate, viewMode]);

  if (!open) return null;

  const toggleCommuteLoop = () => {
    if (autoPlayLoop) {
      setAutoPlayLoop(false);
      onStopSpeak();
      return;
    }
    if (!activeCard) return;
    setAutoPlayLoop(true);
    onSpeak(activeCard.phrase, activeCard.language, {
      rate: speechRate,
      clipId: `flash-${activeCard.id}`,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-[#3d2c24]/35 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="手帳紀錄、口袋好句本與雲端同步"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[88dvh] sm:max-h-dvh bg-[#fcfaf5] rounded-t-3xl sm:rounded-none sm:rounded-l-3xl border-t sm:border-t-0 sm:border-l border-[#e5d9c8] flex flex-col overflow-hidden shadow-xl"
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <div className="w-10 h-1.5 rounded-full bg-[#dfd1be]" />
        </div>

        <div className="px-5 pt-3 pb-3 border-b border-[#ece0cf] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#3d2c24]">小水獺學習手帳</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="關閉視窗"
              className="min-w-[44px] min-h-[44px] rounded-xl text-[#786357] hover:text-[#3d2c24] hover:bg-[#f3eadc] inline-flex items-center justify-center transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#efe4d3]">
            <button
              type="button"
              onClick={() => {
                setAutoPlayLoop(false);
                setDrawerTab('sessions');
              }}
              className={`min-h-[40px] rounded-xl text-xs font-bold transition-all inline-flex items-center justify-center gap-1.5 ${
                drawerTab === 'sessions'
                  ? 'bg-white text-[#3d2c24] shadow-xs'
                  : 'text-[#786357] hover:text-[#3d2c24]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>過往對話</span>
              <span className="font-mono-num opacity-70">({sessions.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab('phrases')}
              className={`min-h-[40px] rounded-xl text-xs font-bold transition-all inline-flex items-center justify-center gap-1.5 ${
                drawerTab === 'phrases'
                  ? 'bg-white text-[#3d2c24] shadow-xs'
                  : 'text-[#786357] hover:text-[#3d2c24]'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>口袋好句本</span>
              <span className="font-mono-num opacity-70">({phrases.length})</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 pb-safe">
          {drawerTab === 'sessions' ? (
            <>
              {/* Cloud Sync Account Card */}
              <section className="rounded-2xl bg-[#f3eadc] border border-[#e5d9c8] p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {user ? (
                      <Cloud className="w-5 h-5 text-[#5e8b73] shrink-0" />
                    ) : (
                      <CloudOff className="w-5 h-5 text-[#786357] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#3d2c24] truncate">
                        {user ? user.displayName || user.email : '目前為本機體驗模式'}
                      </div>
                      <div className="text-xs text-[#786357] truncate">
                        {user
                          ? '已啟用跨裝置同步（iPhone & iPad 共用紀錄）'
                          : '登入 Google 帳號即可跨 iPhone 與 iPad 同步紀錄'}
                      </div>
                    </div>
                  </div>
                </div>

                {syncError && <p className="text-xs text-[#c97a4b] leading-relaxed">{syncError}</p>}

                {user ? (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="w-full min-h-[44px] rounded-xl bg-[#fcfaf5] border border-[#e5d9c8] text-sm font-medium text-[#3d2c24] hover:bg-white inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>登出帳號</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={onSignIn}
                    className="w-full min-h-[44px] rounded-xl bg-[#4a7c8c] text-white text-sm font-semibold hover:bg-[#386270] disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>{authLoading ? '登入連線中...' : '使用 Google 帳號同步紀錄'}</span>
                  </button>
                )}
              </section>

              {/* Speaking Sessions List */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#3d2c24]">過往口說對練</h3>
                  <button
                    type="button"
                    onClick={() => {
                      onNewSession();
                      onClose();
                    }}
                    className="min-h-[38px] px-3 rounded-xl bg-[#f3eadc] hover:bg-[#e8dbc8] text-xs font-semibold text-[#3d2c24] inline-flex items-center gap-1 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>開新對話</span>
                  </button>
                </div>

                {sessions.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#dfd1be] p-6 text-center text-xs text-[#786357]">
                    目前還沒有儲存的口說紀錄。選擇主題和小水獺聊幾句就會自動記下來！
                  </div>
                ) : (
                  <div className="space-y-2">
                    {sessions.map((s) => {
                      const isActive = s.id === activeSessionId;
                      return (
                        <div
                          key={s.id}
                          className={`rounded-2xl border p-3 flex items-center justify-between gap-2 transition-colors ${
                            isActive
                              ? 'bg-white border-[#4a7c8c]'
                              : 'bg-white/70 border-[#e8decf] hover:border-[#4a7c8c]/50'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onSelectSession(s);
                              onClose();
                            }}
                            className="flex-1 min-w-0 text-left space-y-1"
                          >
                            <div className="flex items-center gap-1.5 text-sm font-semibold text-[#3d2c24] truncate">
                              <MessageSquare className="w-3.5 h-3.5 text-[#4a7c8c] shrink-0" />
                              <span className="truncate">{s.title}</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] text-[#786357]">
                              <span>{s.language === 'en' ? '英語' : '日文 N2'}</span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {s.mode === 'ielts'
                                  ? '雅思口說'
                                  : s.mode === 'interest'
                                    ? '興趣自由聊'
                                    : s.jaPoliteness === 'casual'
                                      ? '常體'
                                      : '禮貌體'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num">{s.messageCount} 則</span>
                            </div>
                          </button>
                          <button
                            type="button"
                            aria-label="刪除對話紀錄"
                            onClick={() => onDeleteSession(s.id)}
                            className="min-w-[40px] min-h-[40px] rounded-xl text-[#786357] hover:text-[#c97a4b] hover:bg-[#f3eadc] inline-flex items-center justify-center shrink-0 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          ) : (
            /* POCKET PHRASEBOOK TAB */
            <section className="space-y-4">
              {/* Filter & List/Flashcard view controls */}
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center p-0.5 rounded-xl bg-[#efe4d3]">
                  {(
                    [
                      { id: 'all', label: '全部' },
                      { id: 'en', label: '英語' },
                      { id: 'ja', label: '日文' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setAutoPlayLoop(false);
                        setLangFilter(opt.id);
                        setCardIndex(0);
                      }}
                      className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-all ${
                        langFilter === opt.id
                          ? 'bg-white text-[#3d2c24] shadow-xs'
                          : 'text-[#786357]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="inline-flex items-center p-0.5 rounded-xl bg-[#efe4d3]">
                  <button
                    type="button"
                    onClick={() => {
                      setAutoPlayLoop(false);
                      setViewMode('list');
                    }}
                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-all ${
                      viewMode === 'list' ? 'bg-white text-[#3d2c24] shadow-xs' : 'text-[#786357]'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    <span>清單</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('flashcard')}
                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-all ${
                      viewMode === 'flashcard'
                        ? 'bg-white text-[#3d2c24] shadow-xs'
                        : 'text-[#786357]'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>閃卡</span>
                  </button>
                </div>
              </div>

              {filteredPhrases.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#dfd1be] p-7 text-center space-y-2">
                  <p className="text-sm font-semibold text-[#3d2c24]">口袋好句本還是空的</p>
                  <p className="text-xs text-[#786357] leading-relaxed">
                    在「雅思高分替換說法」、「精修室升級版」或日文對話點擊書籤按鈕，就能收藏好句並在通勤時當閃卡輪播聽！
                  </p>
                </div>
              ) : viewMode === 'flashcard' && activeCard ? (
                /* COMMUTE FLASHCARD REVIEW MODE */
                <div className="space-y-4">
                  <div className="rounded-3xl bg-white border border-[#e5d9c8] p-5 space-y-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-[#786357]">
                      <span>
                        {activeCard.language === 'en' ? '英語好句' : '日文 N2 好句'} ·{' '}
                        {activeCard.source === 'ielts'
                          ? '雅思高分'
                          : activeCard.source === 'roleplay'
                            ? '情境小劇場'
                            : '精修升級'}
                      </span>
                      <span className="font-mono-num">
                        {safeIndex + 1} / {filteredPhrases.length}
                      </span>
                    </div>

                    <div className="text-xl leading-[1.75] font-semibold text-[#3d2c24] py-2">
                      {activeCard.language === 'ja' ? (
                        <FuriganaText
                          text={activeCard.phrase}
                          segments={activeCard.furigana}
                          showFurigana={showFurigana}
                        />
                      ) : (
                        activeCard.phrase
                      )}
                    </div>

                    {showCardNote ? (
                      <div className="space-y-1.5 pt-3 border-t border-[#f0e6d8] text-xs text-[#786357] leading-relaxed">
                        {activeCard.original && (
                          <div>原句：{activeCard.original}</div>
                        )}
                        <div className="text-sm text-[#3d2c24]">{activeCard.noteZh}</div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowCardNote(true)}
                        className="w-full py-2.5 rounded-xl bg-[#f8f2e7] text-xs font-medium text-[#786357] hover:text-[#3d2c24]"
                      >
                        點一下偷看中文解析與原句
                      </button>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          onSpeak(activeCard.phrase, activeCard.language, {
                            rate: speechRate,
                            clipId: `flash-${activeCard.id}`,
                          })
                        }
                        className="min-h-[42px] px-3.5 rounded-xl bg-[#4a7c8c] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#386270]"
                      >
                        <Volume2 className="w-4 h-4" />
                        <span>自然朗讀</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSpeak(activeCard.phrase, activeCard.language, {
                            rate: 0.75,
                            clipId: `flash-slow-${activeCard.id}`,
                          })
                        }
                        className="min-h-[42px] px-3 rounded-xl bg-[#f3eadc] text-[#3d2c24] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#e8dbc8]"
                      >
                        <Turtle className="w-4 h-4" />
                        <span>慢速</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCardNote((v) => !v)}
                        className="min-h-[42px] px-3 rounded-xl bg-[#f8f2e7] text-[#786357] text-xs font-medium inline-flex items-center gap-1 hover:text-[#3d2c24]"
                      >
                        {showCardNote ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{showCardNote ? '隱藏解析' : '顯示解析'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Prev / Commute Auto-Play / Next */}
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAutoPlayLoop(false);
                        setCardIndex((i) => (i - 1 + filteredPhrases.length) % filteredPhrases.length);
                      }}
                      className="min-w-[46px] min-h-[46px] rounded-2xl bg-[#f3eadc] border border-[#e5d9c8] text-[#3d2c24] inline-flex items-center justify-center hover:bg-[#eadcc8]"
                      aria-label="上一張好句卡"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>

                    <button
                      type="button"
                      onClick={toggleCommuteLoop}
                      className={`flex-1 min-h-[46px] px-4 rounded-2xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                        autoPlayLoop
                          ? 'bg-[#c97a4b] text-white'
                          : 'bg-[#5e8b73] text-white hover:bg-[#48705b]'
                      }`}
                    >
                      {autoPlayLoop ? (
                        <>
                          <Square className="w-3.5 h-3.5 fill-current" />
                          <span>停止通勤輪播</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4 fill-current" />
                          <span>通勤自動輪播聽</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAutoPlayLoop(false);
                        setCardIndex((i) => (i + 1) % filteredPhrases.length);
                      }}
                      className="min-w-[46px] min-h-[46px] rounded-2xl bg-[#f3eadc] border border-[#e5d9c8] text-[#3d2c24] inline-flex items-center justify-center hover:bg-[#eadcc8]"
                      aria-label="下一張好句卡"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              ) : (
                /* LIST VIEW */
                <div className="space-y-2.5">
                  {filteredPhrases.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-2xl bg-white border border-[#e8decf] p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#786357]">
                        <span>
                          {item.language === 'en' ? '英語' : '日文 N2'} ·{' '}
                          {item.source === 'ielts'
                            ? '雅思高分'
                            : item.source === 'roleplay'
                              ? '情境小劇場'
                              : '精修升級'}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              onSpeak(item.phrase, item.language, {
                                rate: speechRate,
                                clipId: `phrase-${item.id}`,
                              })
                            }
                            aria-label="聽發音"
                            className="min-w-[34px] min-h-[34px] rounded-lg bg-[#f3eadc] text-[#4a7c8c] inline-flex items-center justify-center hover:bg-[#e8dbc8]"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeletePhrase(item.id)}
                            aria-label="移除收藏"
                            className="min-w-[34px] min-h-[34px] rounded-lg text-[#786357] hover:text-[#c97a4b] hover:bg-[#f3eadc] inline-flex items-center justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="text-sm font-semibold text-[#3d2c24] leading-[1.7]">
                        {item.language === 'ja' ? (
                          <FuriganaText
                            text={item.phrase}
                            segments={item.furigana}
                            showFurigana={showFurigana}
                          />
                        ) : (
                          item.phrase
                        )}
                      </div>

                      <p className="text-xs text-[#786357] leading-relaxed">{item.noteZh}</p>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
