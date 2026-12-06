import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Bookmark,
  BookOpen,
  Cloud,
  Eye,
  EyeOff,
  Keyboard,
  Loader2,
  Mic,
  PenLine,
  Send,
  Square,
  X,
  Zap,
} from 'lucide-react';
import { auth, googleProvider, isFirebaseConfigured } from './firebase';
import { GrammarClinic, evaluateShadowing } from './components/GrammarClinic';
import { HistoryDrawer } from './components/HistoryDrawer';
import { OtterMascot } from './components/OtterMascot';
import { SpeakingRoom } from './components/SpeakingRoom';
import { useSpeechInput } from './hooks/useSpeechInput';
import { useVoicePlayer } from './hooks/useVoicePlayer';
import {
  requestChatReply,
  requestGrammarDiagnosis,
  requestIeltsSummary,
} from './services/api';
import {
  addSessionMessage,
  createUserSession,
  deleteDiagnosticRecord,
  deletePhraseRecord,
  deleteUserSession,
  listDiagnostics,
  listSavedPhrases,
  listSessionMessages,
  listUserSessions,
  loadUserPreferences,
  saveDiagnosticRecord,
  savePhraseRecord,
  saveUserPreferences,
  updateDiagnosticShadowScore,
  updateSessionMessageCount,
} from './services/firestoreService';
import {
  DEFAULT_PREFERENCES,
  SPEECH_RATES,
  type ActiveTab,
  type ChatMessage,
  type EnSubMode,
  type FuriganaSegment,
  type GrammarDiagnostic,
  type IeltsPart,
  type IeltsSummaryReport,
  type InputMode,
  type JaPoliteness,
  type JaRoleplayScenario,
  type JaSubMode,
  type Language,
  type OtterMood,
  type PracticeSession,
  type SavedPhrase,
  type SpeechRate,
  type UserPreferences,
  type VoiceEngine,
} from './types';

const LS_PREFS_KEY = 'shirley_otter_prefs_v1';
const LS_SESSIONS_KEY = 'shirley_otter_sessions_v1';
const LS_MSGS_PREFIX = 'shirley_otter_msgs_v1_';
const LS_DIAG_KEY = 'shirley_otter_diagnostics_v1';
const LS_PHRASES_KEY = 'shirley_otter_phrases_v1';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now()}_${rand}`;
}

function loadLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveLocalJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

function formatSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  const [prefs, setPrefs] = useState<UserPreferences>(() => ({
    ...DEFAULT_PREFERENCES,
    ...loadLocalJson<Partial<UserPreferences>>(LS_PREFS_KEY, {}),
  }));
  const [activeTab, setActiveTab] = useState<ActiveTab>('practice');
  const [activeIeltsPart, setActiveIeltsPart] = useState<IeltsPart>('part1');
  const [jaSubMode, setJaSubMode] = useState<JaSubMode>('topic');
  const [activeRoleplay, setActiveRoleplay] = useState<JaRoleplayScenario | null>(null);
  const [activeTopicLabel, setActiveTopicLabel] = useState('');

  // Auth & Cloud sync state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerInitialTab, setDrawerInitialTab] = useState<'sessions' | 'phrases'>('sessions');

  // Speaking sessions & messages
  const [sessions, setSessions] = useState<PracticeSession[]>(() =>
    loadLocalJson<PracticeSession[]>(LS_SESSIONS_KEY, [])
  );
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoadingAi, setIsLoadingAi] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const [showTextComposer, setShowTextComposer] = useState(false);
  const [part2Draft, setPart2Draft] = useState('');
  const [apiError, setApiError] = useState<string | null>(null);

  // IELTS 4-Dimension Summary Report
  const [ieltsReport, setIeltsReport] = useState<IeltsSummaryReport | null>(null);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);

  // Pocket Phrasebook
  const [savedPhrases, setSavedPhrases] = useState<SavedPhrase[]>(() =>
    loadLocalJson<SavedPhrase[]>(LS_PHRASES_KEY, [])
  );

  // Grammar clinic state
  const [clinicInput, setClinicInput] = useState('');
  const [isDiagnosing, setIsDiagnosing] = useState(false);
  const [diagnostics, setDiagnostics] = useState<GrammarDiagnostic[]>(() =>
    loadLocalJson<GrammarDiagnostic[]>(LS_DIAG_KEY, [])
  );
  const [currentDiagnostic, setCurrentDiagnostic] = useState<GrammarDiagnostic | null>(null);
  const [shadowSpokenText, setShadowSpokenText] = useState('');

  // Voice target routing ('chat' | 'part2' | 'clinic_input' | 'clinic_shadow')
  const [voiceTarget, setVoiceTarget] = useState<'chat' | 'part2' | 'clinic_input' | 'clinic_shadow'>('chat');
  const voiceTargetRef = useRef(voiceTarget);
  voiceTargetRef.current = voiceTarget;

  const [celebrateUntil, setCelebrateUntil] = useState(0);
  const prefsSaveTimerRef = useRef<number | null>(null);
  const skipNextPrefSyncRef = useRef(false);
  const sendUserReplyRef = useRef<(text: string, isPart2?: boolean) => Promise<void>>(async () => {});

  const voicePlayer = useVoicePlayer(prefs.speechRate, prefs.voiceEngine);

  const triggerCelebrate = useCallback(() => {
    setCelebrateUntil(Date.now() + 3600);
  }, []);

  // Auth listener & initial cloud hydration
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setSyncError(null);
      if (!nextUser) return;

      try {
        const [remotePrefs, remoteSessions, remoteDiagnostics, remotePhrases] = await Promise.all([
          loadUserPreferences(nextUser.uid),
          listUserSessions(nextUser.uid),
          listDiagnostics(nextUser.uid),
          listSavedPhrases(nextUser.uid),
        ]);
        if (remotePrefs) {
          skipNextPrefSyncRef.current = true;
          setPrefs((prev) => {
            const merged = { ...prev, ...remotePrefs, voiceEngine: prev.voiceEngine };
            saveLocalJson(LS_PREFS_KEY, merged);
            return merged;
          });
        }
        setSessions(remoteSessions);
        setDiagnostics(remoteDiagnostics);
        setSavedPhrases(remotePhrases);
        if (remoteDiagnostics.length > 0 && !currentDiagnostic) {
          setCurrentDiagnostic(remoteDiagnostics[0]);
        }
      } catch (err) {
        console.error('Failed to sync from Firestore:', err);
        setSyncError('雲端紀錄同步遇到暫時異常，請稍後再試。');
      }
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist prefs locally + debounced cloud sync
  useEffect(() => {
    saveLocalJson(LS_PREFS_KEY, prefs);
    if (!authReady || !user) return;
    if (skipNextPrefSyncRef.current) {
      skipNextPrefSyncRef.current = false;
      return;
    }
    if (prefsSaveTimerRef.current !== null) {
      window.clearTimeout(prefsSaveTimerRef.current);
    }
    prefsSaveTimerRef.current = window.setTimeout(() => {
      void saveUserPreferences(user.uid, prefs).catch((err) => {
        console.error('Pref sync error:', err);
      });
    }, 1200);
    return () => {
      if (prefsSaveTimerRef.current !== null) {
        window.clearTimeout(prefsSaveTimerRef.current);
      }
    };
  }, [authReady, prefs, user]);

  // Clear celebrate timer
  useEffect(() => {
    if (!celebrateUntil) return;
    const remaining = celebrateUntil - Date.now();
    if (remaining <= 0) {
      setCelebrateUntil(0);
      return;
    }
    const id = window.setTimeout(() => setCelebrateUntil(0), remaining);
    return () => window.clearTimeout(id);
  }, [celebrateUntil]);

  // Pocket Phrasebook helpers
  const isPhraseSaved = useCallback(
    (phrase: string) => {
      const norm = phrase.trim().toLowerCase();
      return savedPhrases.some((p) => p.phrase.trim().toLowerCase() === norm);
    },
    [savedPhrases]
  );

  const handleToggleSavePhrase = useCallback(
    (payload: {
      language: Language;
      phrase: string;
      furigana?: FuriganaSegment[];
      original?: string;
      noteZh: string;
      source: 'ielts' | 'clinic' | 'roleplay';
    }) => {
      const norm = payload.phrase.trim().toLowerCase();
      const existing = savedPhrases.find((p) => p.phrase.trim().toLowerCase() === norm);
      if (existing) {
        setSavedPhrases((prev) => {
          const next = prev.filter((p) => p.id !== existing.id);
          if (!user) saveLocalJson(LS_PHRASES_KEY, next);
          return next;
        });
        if (user) {
          void deletePhraseRecord(user.uid, existing.id).catch((err) =>
            console.error('Phrase delete error:', err)
          );
        }
        return;
      }

      const newPhrase: SavedPhrase = {
        id: makeId('phr'),
        language: payload.language,
        phrase: payload.phrase.trim(),
        furigana: payload.furigana,
        original: payload.original,
        noteZh: payload.noteZh.trim() || '收藏好句',
        source: payload.source,
        createdAt: Date.now(),
      };
      setSavedPhrases((prev) => {
        const next = [newPhrase, ...prev].slice(0, 60);
        if (!user) saveLocalJson(LS_PHRASES_KEY, next);
        return next;
      });
      if (user) {
        void savePhraseRecord(user.uid, newPhrase).catch((err) =>
          console.error('Phrase save error:', err)
        );
      }
    },
    [savedPhrases, user]
  );

  const handleDeletePhrase = useCallback(
    (phraseId: string) => {
      setSavedPhrases((prev) => {
        const next = prev.filter((p) => p.id !== phraseId);
        if (!user) saveLocalJson(LS_PHRASES_KEY, next);
        return next;
      });
      if (user) {
        void deletePhraseRecord(user.uid, phraseId).catch((err) =>
          console.error('Phrase delete error:', err)
        );
      }
    },
    [user]
  );

  const handleTranscriptReady = useCallback(
    (spokenText: string) => {
      const target = voiceTargetRef.current;
      if (target === 'part2') {
        setPart2Draft((prev) => (prev ? `${prev} ${spokenText}` : spokenText));
        return;
      }
      if (target === 'clinic_input') {
        setClinicInput((prev) => (prev ? `${prev} ${spokenText}` : spokenText));
        return;
      }
      if (target === 'clinic_shadow') {
        setShadowSpokenText(spokenText);
        if (currentDiagnostic) {
          const evalRes = evaluateShadowing(
            currentDiagnostic.upgradedText,
            spokenText,
            currentDiagnostic.language
          );
          if (evalRes.score >= 75) {
            triggerCelebrate();
          }
          const bestScore = Math.max(currentDiagnostic.shadowScore ?? 0, evalRes.score);
          const updatedItem: GrammarDiagnostic = {
            ...currentDiagnostic,
            shadowScore: bestScore,
            updatedAt: Date.now(),
          };
          setCurrentDiagnostic(updatedItem);
          setDiagnostics((prev) => {
            const next = prev.map((d) => (d.id === updatedItem.id ? updatedItem : d));
            if (!user) saveLocalJson(LS_DIAG_KEY, next);
            return next;
          });
          if (user) {
            void updateDiagnosticShadowScore(user.uid, updatedItem.id, bestScore).catch((err) =>
              console.error('Shadow score sync failed:', err)
            );
          }
        }
        return;
      }

      // Hands-free commute auto-send mode!
      if (prefs.autoSendVoice) {
        const merged = [chatDraft.trim(), spokenText.trim()].filter(Boolean).join(' ');
        if (merged) {
          void sendUserReplyRef.current(merged, false);
          return;
        }
      }

      // Default: put into editable preview so Shirley can send directly or tweak
      setChatDraft((prev) => (prev ? `${prev} ${spokenText}` : spokenText));
      setShowTextComposer(true);
    },
    [chatDraft, currentDiagnostic, prefs.autoSendVoice, triggerCelebrate, user]
  );

  const speechInput = useSpeechInput({
    language:
      activeTab === 'clinic' && currentDiagnostic && voiceTarget === 'clinic_shadow'
        ? currentDiagnostic.language
        : prefs.language,
    inputMode: prefs.inputMode,
    autoStopOnSilence: voiceTarget !== 'part2',
    silenceMs: 2500,
    onTranscriptReady: handleTranscriptReady,
    onBeforeStart: () => voicePlayer.stop(),
  });

  // Otter companion live mood
  const otterMood: OtterMood = useMemo(() => {
    if (celebrateUntil > Date.now()) return 'celebrate';
    if (isLoadingAi || isDiagnosing || isGeneratingReport || speechInput.isTranscribing) {
      return 'thinking';
    }
    if (speechInput.isListening) return 'listening';
    if (voicePlayer.status === 'playing') return 'speaking';
    return 'idle';
  }, [
    celebrateUntil,
    isDiagnosing,
    isGeneratingReport,
    isLoadingAi,
    speechInput.isListening,
    speechInput.isTranscribing,
    voicePlayer.status,
  ]);

  // Persist session + message helper
  const persistSessionAndMessage = useCallback(
    async (sessionObj: PracticeSession, msg: ChatMessage, isNewSession: boolean) => {
      if (user) {
        if (isNewSession) {
          await createUserSession(user.uid, {
            id: sessionObj.id,
            title: sessionObj.title,
            language: sessionObj.language,
            mode: sessionObj.mode,
            ieltsPart: sessionObj.ieltsPart,
            jaPoliteness: sessionObj.jaPoliteness,
            topic: sessionObj.topic,
            messageCount: sessionObj.messageCount,
          });
        } else {
          await updateSessionMessageCount(user.uid, sessionObj.id, sessionObj.messageCount);
        }
        await addSessionMessage(user.uid, sessionObj.id, msg);
      } else {
        setSessions((prev) => {
          const exists = prev.some((s) => s.id === sessionObj.id);
          const next = exists
            ? [sessionObj, ...prev.filter((s) => s.id !== sessionObj.id)]
            : [sessionObj, ...prev].slice(0, 25);
          saveLocalJson(LS_SESSIONS_KEY, next);
          return next;
        });
      }
    },
    [user]
  );

  const updateLocalMessagesCache = useCallback(
    (sessionId: string, nextMessages: ChatMessage[]) => {
      if (!user) {
        saveLocalJson(`${LS_MSGS_PREFIX}${sessionId}`, nextMessages);
      }
    },
    [user]
  );

  // Start a new AI-initiated speaking session (IELTS part / Interest / Japanese topic or roleplay)
  const startSpeakingSession = useCallback(
    async (opts: {
      language: Language;
      enSubMode: EnSubMode;
      ieltsPart?: IeltsPart;
      jaPoliteness: JaPoliteness;
      topicPrompt: string;
      displayLabel: string;
      roleplayScenario?: JaRoleplayScenario | null;
    }) => {
      voicePlayer.stop();
      speechInput.cancel();
      setApiError(null);
      setIsLoadingAi(true);
      setPart2Draft('');
      setChatDraft('');
      setIeltsReport(null);
      setActiveRoleplay(opts.roleplayScenario ?? null);

      const sessionId = makeId('sess');
      const mode: PracticeSession['mode'] =
        opts.language === 'ja' ? 'ja_daily' : opts.enSubMode;

      const newSession: PracticeSession = {
        id: sessionId,
        title: opts.displayLabel,
        language: opts.language,
        mode,
        ieltsPart: mode === 'ielts' ? opts.ieltsPart : undefined,
        jaPoliteness: opts.language === 'ja' ? opts.jaPoliteness : undefined,
        topic: opts.displayLabel,
        messageCount: 1,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      setActiveSessionId(sessionId);
      setActiveTopicLabel(opts.displayLabel);
      setMessages([]);

      try {
        const res = await requestChatReply({
          language: opts.language,
          enSubMode: opts.enSubMode,
          ieltsPart: opts.ieltsPart,
          jaPoliteness: opts.jaPoliteness,
          topic: opts.topicPrompt,
          roleplayScenario: opts.roleplayScenario
            ? {
                title: opts.roleplayScenario.title,
                settingZh: opts.roleplayScenario.settingZh,
                roleZh: opts.roleplayScenario.roleZh,
                missionZh: opts.roleplayScenario.missionZh,
              }
            : null,
          action: 'start',
          history: [],
        });

        const assistantMsg: ChatMessage = {
          id: makeId('msg'),
          role: 'assistant',
          text: res.replyText,
          translationZh: res.translationZh,
          furigana: res.furigana,
          ieltsUpgrades: res.ieltsUpgrades,
          cueCard: res.cueCard,
          otterMood: res.otterMood,
          quickHints: res.quickHints,
          missionTipZh: res.missionTipZh,
          missionDone: res.missionDone,
          createdAt: Date.now(),
        };

        const nextMsgs = [assistantMsg];
        setMessages(nextMsgs);
        updateLocalMessagesCache(sessionId, nextMsgs);
        setSessions((prev) => [newSession, ...prev.filter((s) => s.id !== sessionId)].slice(0, 25));

        void persistSessionAndMessage(newSession, assistantMsg, true).catch((err) =>
          console.error('Session save error:', err)
        );

        void voicePlayer.speak(assistantMsg.text, opts.language, {
          rate: prefs.speechRate,
          clipId: `stage-normal-${assistantMsg.id}`,
        });
      } catch (err) {
        setApiError(err instanceof Error ? err.message : '無法啟動對話，請再試一次。');
      } finally {
        setIsLoadingAi(false);
      }
    },
    [persistSessionAndMessage, prefs.speechRate, speechInput, updateLocalMessagesCache, voicePlayer]
  );

  // Send Shirley's spoken or typed reply
  const sendUserReply = useCallback(
    async (text: string, isPart2Monologue = false) => {
      const cleaned = text.trim();
      if (!cleaned || isLoadingAi) return;

      voicePlayer.stop();
      setApiError(null);
      setIsLoadingAi(true);
      if (isPart2Monologue) {
        setPart2Draft('');
      } else {
        setChatDraft('');
      }

      const mode: PracticeSession['mode'] =
        prefs.language === 'ja' ? 'ja_daily' : prefs.enSubMode;

      let sessionId = activeSessionId;
      let isNewSession = false;
      if (!sessionId) {
        sessionId = makeId('sess');
        isNewSession = true;
        setActiveSessionId(sessionId);
      }

      const userMsg: ChatMessage = {
        id: makeId('msg'),
        role: 'user',
        text: cleaned,
        createdAt: Date.now(),
      };

      const prevHistory = messages.map((m) => ({ role: m.role, text: m.text }));
      const withUserMsgs = [...messages, userMsg];
      setMessages(withUserMsgs);
      updateLocalMessagesCache(sessionId, withUserMsgs);

      const sessionSnapshot: PracticeSession = {
        id: sessionId,
        title:
          activeTopicLabel ||
          (prefs.language === 'en'
            ? prefs.enSubMode === 'ielts'
              ? `雅思 ${activeIeltsPart.toUpperCase()}`
              : '英語自由聊'
            : '日文 N2 日常'),
        language: prefs.language,
        mode,
        ieltsPart: mode === 'ielts' ? activeIeltsPart : undefined,
        jaPoliteness: prefs.language === 'ja' ? prefs.jaPoliteness : undefined,
        topic: activeTopicLabel || '自由練習',
        messageCount: withUserMsgs.length,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      void persistSessionAndMessage(sessionSnapshot, userMsg, isNewSession).catch((err) =>
        console.error('User msg save error:', err)
      );

      try {
        const res = await requestChatReply({
          language: prefs.language,
          enSubMode: prefs.enSubMode,
          ieltsPart: activeIeltsPart,
          jaPoliteness: prefs.jaPoliteness,
          topic: activeTopicLabel,
          roleplayScenario:
            prefs.language === 'ja' && activeRoleplay
              ? {
                  title: activeRoleplay.title,
                  settingZh: activeRoleplay.settingZh,
                  roleZh: activeRoleplay.roleZh,
                  missionZh: activeRoleplay.missionZh,
                }
              : null,
          action: isPart2Monologue ? 'part2_feedback' : 'reply',
          history: prevHistory,
          userMessage: cleaned,
        });

        const assistantMsg: ChatMessage = {
          id: makeId('msg'),
          role: 'assistant',
          text: res.replyText,
          translationZh: res.translationZh,
          furigana: res.furigana,
          ieltsUpgrades: res.ieltsUpgrades,
          otterMood: res.otterMood,
          quickHints: res.quickHints,
          missionTipZh: res.missionTipZh,
          missionDone: res.missionDone,
          createdAt: Date.now(),
        };

        const finalMsgs = [...withUserMsgs, assistantMsg];
        setMessages(finalMsgs);
        updateLocalMessagesCache(sessionId, finalMsgs);

        const updatedSession: PracticeSession = {
          ...sessionSnapshot,
          messageCount: finalMsgs.length,
          updatedAt: Date.now(),
        };
        setSessions((prev) =>
          [updatedSession, ...prev.filter((s) => s.id !== sessionId)].slice(0, 25)
        );

        void persistSessionAndMessage(updatedSession, assistantMsg, false).catch((err) =>
          console.error('Assistant msg save error:', err)
        );

        if (isPart2Monologue || res.otterMood === 'celebrate' || res.missionDone) {
          triggerCelebrate();
        }

        void voicePlayer.speak(assistantMsg.text, prefs.language, {
          rate: prefs.speechRate,
          clipId: `stage-normal-${assistantMsg.id}`,
        });
      } catch (err) {
        setApiError(err instanceof Error ? err.message : '小水獺暫時沒聽到，請再送出一次。');
      } finally {
        setIsLoadingAi(false);
      }
    },
    [
      activeIeltsPart,
      activeRoleplay,
      activeSessionId,
      activeTopicLabel,
      isLoadingAi,
      messages,
      persistSessionAndMessage,
      prefs.enSubMode,
      prefs.jaPoliteness,
      prefs.language,
      prefs.speechRate,
      triggerCelebrate,
      updateLocalMessagesCache,
      voicePlayer,
    ]
  );

  sendUserReplyRef.current = sendUserReply;

  // IELTS 4-dimension session summary generator
  const handleGenerateIeltsReport = useCallback(async () => {
    if (isGeneratingReport || messages.length === 0) return;
    setIsGeneratingReport(true);
    setApiError(null);
    try {
      const report = await requestIeltsSummary({
        topic: activeTopicLabel || 'IELTS Speaking Practice',
        ieltsPart: activeIeltsPart,
        history: messages.map((m) => ({ role: m.role, text: m.text })),
      });
      setIeltsReport(report);
      triggerCelebrate();
    } catch (err) {
      setApiError(err instanceof Error ? err.message : '無法產生雅思小結報告，請再試一次。');
    } finally {
      setIsGeneratingReport(false);
    }
  }, [activeIeltsPart, activeTopicLabel, isGeneratingReport, messages, triggerCelebrate]);

  // Grammar clinic diagnosis handler
  const handleDiagnose = useCallback(
    async (text: string) => {
      const cleaned = text.trim();
      if (!cleaned || isDiagnosing) return;

      voicePlayer.stop();
      setApiError(null);
      setIsDiagnosing(true);
      setShadowSpokenText('');

      try {
        const res = await requestGrammarDiagnosis({
          language: prefs.language,
          jaPoliteness: prefs.jaPoliteness,
          inputText: cleaned,
        });

        const record: GrammarDiagnostic = {
          id: makeId('diag'),
          language: prefs.language,
          jaPoliteness: prefs.language === 'ja' ? prefs.jaPoliteness : undefined,
          inputText: cleaned,
          correctedText: res.correctedText,
          correctedFurigana: res.correctedFurigana,
          upgradedText: res.upgradedText,
          upgradedFurigana: res.upgradedFurigana,
          explanationZh: res.explanationZh,
          keyPoints: res.keyPoints || [],
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };

        setCurrentDiagnostic(record);
        setDiagnostics((prev) => {
          const next = [record, ...prev].slice(0, 30);
          if (!user) saveLocalJson(LS_DIAG_KEY, next);
          return next;
        });

        if (user) {
          void saveDiagnosticRecord(user.uid, record).catch((err) =>
            console.error('Diagnostic save error:', err)
          );
        }

        void voicePlayer.speak(record.upgradedText, record.language, {
          rate: prefs.speechRate,
          clipId: `clinic-upg-${record.id}`,
        });
      } catch (err) {
        setApiError(err instanceof Error ? err.message : '精修分析失敗，請再試一次。');
      } finally {
        setIsDiagnosing(false);
      }
    },
    [isDiagnosing, prefs.jaPoliteness, prefs.language, prefs.speechRate, user, voicePlayer]
  );

  // One-tap send user message from SpeakingRoom directly into GrammarClinic!
  const handleSendMessageToClinic = useCallback(
    (text: string) => {
      voicePlayer.stop();
      speechInput.cancel();
      setActiveTab('clinic');
      setClinicInput(text);
      void handleDiagnose(text);
    },
    [handleDiagnose, speechInput, voicePlayer]
  );

  const handleLanguageSwitch = (lang: Language) => {
    if (lang === prefs.language) return;
    voicePlayer.stop();
    speechInput.cancel();
    setPrefs((p) => ({ ...p, language: lang }));
    setActiveSessionId(null);
    setActiveTopicLabel('');
    setActiveRoleplay(null);
    setIeltsReport(null);
    setMessages([]);
    setPart2Draft('');
  };

  const handleSelectSession = async (session: PracticeSession) => {
    voicePlayer.stop();
    speechInput.cancel();
    setActiveTab('practice');
    setActiveSessionId(session.id);
    setActiveTopicLabel(session.title);
    setActiveRoleplay(null);
    setIeltsReport(null);
    setPrefs((p) => ({
      ...p,
      language: session.language,
      enSubMode:
        session.mode === 'interest'
          ? 'interest'
          : session.mode === 'ielts'
            ? 'ielts'
            : p.enSubMode,
      jaPoliteness: session.jaPoliteness || p.jaPoliteness,
    }));
    if (session.ieltsPart) setActiveIeltsPart(session.ieltsPart);

    if (user) {
      try {
        const loaded = await listSessionMessages(user.uid, session.id);
        setMessages(loaded);
      } catch (err) {
        console.error('Load session messages failed:', err);
        setApiError('載入歷史對話時發生問題，請稍後再試。');
      }
    } else {
      setMessages(loadLocalJson<ChatMessage[]>(`${LS_MSGS_PREFIX}${session.id}`, []));
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== sessionId);
      if (!user) saveLocalJson(LS_SESSIONS_KEY, next);
      return next;
    });
    if (activeSessionId === sessionId) {
      setActiveSessionId(null);
      setActiveTopicLabel('');
      setActiveRoleplay(null);
      setIeltsReport(null);
      setMessages([]);
    }
    if (user) {
      try {
        await deleteUserSession(user.uid, sessionId);
      } catch (err) {
        console.error('Delete session error:', err);
      }
    } else {
      try {
        localStorage.removeItem(`${LS_MSGS_PREFIX}${sessionId}`);
      } catch {
        // ignore
      }
    }
  };

  const handleDeleteDiagnostic = async (id: string) => {
    setDiagnostics((prev) => {
      const next = prev.filter((d) => d.id !== id);
      if (!user) saveLocalJson(LS_DIAG_KEY, next);
      return next;
    });
    if (currentDiagnostic?.id === id) {
      setCurrentDiagnostic(null);
      setShadowSpokenText('');
    }
    if (user) {
      try {
        await deleteDiagnosticRecord(user.uid, id);
      } catch (err) {
        console.error('Delete diagnostic error:', err);
      }
    }
  };

  const handleSignIn = async () => {
    if (!isFirebaseConfigured || !auth || !googleProvider) {
      setSyncError('目前尚未設定 Firebase 環境變數，資料會安全儲存在此裝置本機瀏覽器中。');
      return;
    }
    setAuthLoading(true);
    setSyncError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        setSyncError('Google 登入未完成，請允許彈出視窗後再試一次。');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (auth) {
      await signOut(auth);
    }
    setSessions(loadLocalJson<PracticeSession[]>(LS_SESSIONS_KEY, []));
    setDiagnostics(loadLocalJson<GrammarDiagnostic[]>(LS_DIAG_KEY, []));
    setSavedPhrases(loadLocalJson<SavedPhrase[]>(LS_PHRASES_KEY, []));
  };

  const startVoiceFor = (target: 'chat' | 'part2' | 'clinic_input' | 'clinic_shadow') => {
    setVoiceTarget(target);
    voiceTargetRef.current = target;
    speechInput.toggle();
  };

  const openDrawer = (tab: 'sessions' | 'phrases') => {
    setDrawerInitialTab(tab);
    setDrawerOpen(true);
  };

  return (
    <div className="min-h-dvh bg-[#fcfaf5] text-[#3d2c24] flex flex-col">
      {/* COMPACT STICKY TOP BAR (single-row, thumb-aware) */}
      <header className="sticky top-0 z-30 bg-[#fcfaf5]/92 backdrop-blur-md border-b border-[#ece0cf] pt-safe">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-1.5">
          {/* Left: Brand mark */}
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <OtterMascot mood={otterMood} size="sm" className="!w-9 !h-9" />
            <span className="font-display text-sm sm:text-base font-bold text-[#3d2c24] whitespace-nowrap">
              小水獺雙語私教
            </span>
          </div>

          {/* Right: Language switch + Translation + Furigana (JP) + Phrasebook + Cloud/History */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <div
              role="group"
              aria-label="切換練習語言"
              className="inline-flex items-center p-0.5 rounded-xl bg-[#efe4d3] border border-[#e5d9c8]"
            >
              <button
                type="button"
                onClick={() => handleLanguageSwitch('en')}
                className={`min-h-[34px] px-2 sm:px-3 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                  prefs.language === 'en'
                    ? 'bg-white text-[#4a7c8c] shadow-xs'
                    : 'text-[#786357] hover:text-[#3d2c24]'
                }`}
              >
                英語
              </button>
              <button
                type="button"
                onClick={() => handleLanguageSwitch('ja')}
                className={`min-h-[34px] px-2 sm:px-3 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                  prefs.language === 'ja'
                    ? 'bg-white text-[#5e8b73] shadow-xs'
                    : 'text-[#786357] hover:text-[#3d2c24]'
                }`}
              >
                日文
              </button>
            </div>

            <button
              type="button"
              onClick={() => setPrefs((p) => ({ ...p, showTranslation: !p.showTranslation }))}
              aria-pressed={prefs.showTranslation}
              title={prefs.showTranslation ? '隱藏中文翻譯' : '顯示中文翻譯'}
              className={`min-h-[36px] px-2 sm:px-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 border transition-colors whitespace-nowrap ${
                prefs.showTranslation
                  ? 'bg-[#f3eadc] border-[#dfd1be] text-[#3d2c24]'
                  : 'bg-white border-[#e5d9c8] text-[#786357]'
              }`}
            >
              {prefs.showTranslation ? (
                <Eye className="w-3.5 h-3.5 text-[#4a7c8c]" />
              ) : (
                <EyeOff className="w-3.5 h-3.5" />
              )}
              <span className="hidden xs:inline sm:inline">翻譯</span>
            </button>

            {prefs.language === 'ja' && (
              <button
                type="button"
                onClick={() => setPrefs((p) => ({ ...p, showFurigana: !p.showFurigana }))}
                aria-pressed={prefs.showFurigana}
                title={prefs.showFurigana ? '隱藏漢字平假名' : '顯示漢字平假名'}
                className={`min-h-[36px] px-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                  prefs.showFurigana
                    ? 'bg-[#5e8b73] border-[#5e8b73] text-white'
                    : 'bg-white border-[#e5d9c8] text-[#786357]'
                }`}
              >
                假名
              </button>
            )}

            <button
              type="button"
              onClick={() => openDrawer('phrases')}
              aria-label="開啟口袋好句本"
              title="口袋好句本（通勤閃卡）"
              className="min-h-[36px] min-w-[36px] sm:px-2.5 rounded-xl bg-white border border-[#e5d9c8] text-[#3d2c24] hover:bg-[#f3eadc] inline-flex items-center justify-center gap-1 transition-colors"
            >
              <Bookmark className="w-3.5 h-3.5 text-[#c97a4b]" />
              <span className="hidden sm:inline text-xs font-medium whitespace-nowrap">好句本</span>
              {savedPhrases.length > 0 && (
                <span className="font-mono-num text-[11px] font-semibold text-[#786357]">
                  {savedPhrases.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => openDrawer('sessions')}
              aria-label="開啟手帳紀錄與雲端同步"
              className="min-h-[36px] min-w-[36px] sm:px-2.5 rounded-xl bg-white border border-[#e5d9c8] text-[#3d2c24] hover:bg-[#f3eadc] inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              {user ? (
                <Cloud className="w-4 h-4 text-[#5e8b73]" />
              ) : (
                <BookOpen className="w-4 h-4 text-[#786357]" />
              )}
              <span className="hidden sm:inline text-xs font-medium whitespace-nowrap">
                {user ? '已同步' : '紀錄'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT WORKSPACE */}
      <main
        className={`flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-6 pt-4 space-y-4 ${
          activeTab === 'practice' ? 'pb-48 sm:pb-44' : 'pb-12'
        }`}
      >
        {/* Two Core Tabs Switcher */}
        <nav aria-label="主要練習分頁" className="grid grid-cols-2 gap-2 max-w-xl">
          <button
            type="button"
            onClick={() => {
              voicePlayer.stop();
              speechInput.cancel();
              setActiveTab('practice');
            }}
            className={`min-h-[46px] px-4 rounded-2xl text-sm font-bold inline-flex items-center justify-center gap-2 border transition-all whitespace-nowrap ${
              activeTab === 'practice'
                ? 'bg-[#3d2c24] border-[#3d2c24] text-[#fcfaf5]'
                : 'bg-[#f3eadc] border-[#e5d9c8] text-[#786357] hover:text-[#3d2c24]'
            }`}
          >
            <Mic className="w-4 h-4" />
            <span>口說對練室</span>
          </button>
          <button
            type="button"
            onClick={() => {
              voicePlayer.stop();
              speechInput.cancel();
              setActiveTab('clinic');
            }}
            className={`min-h-[46px] px-4 rounded-2xl text-sm font-bold inline-flex items-center justify-center gap-2 border transition-all whitespace-nowrap ${
              activeTab === 'clinic'
                ? 'bg-[#3d2c24] border-[#3d2c24] text-[#fcfaf5]'
                : 'bg-[#f3eadc] border-[#e5d9c8] text-[#786357] hover:text-[#3d2c24]'
            }`}
          >
            <PenLine className="w-4 h-4" />
            <span>文法精修診斷室</span>
          </button>
        </nav>

        {/* Inline non-blocking error banner */}
        {(apiError || speechInput.error) && (
          <div
            role="alert"
            className="rounded-2xl bg-[#fff4ec] border border-[#e8c6ae] px-4 py-3 flex items-center justify-between gap-3 text-sm text-[#8d4924]"
          >
            <span>{apiError || speechInput.error}</span>
            <button
              type="button"
              onClick={() => {
                setApiError(null);
                speechInput.clearError();
              }}
              aria-label="關閉提示"
              className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-[#f7e3d4] inline-flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Active Tab View */}
        {activeTab === 'practice' ? (
          <SpeakingRoom
            language={prefs.language}
            enSubMode={prefs.enSubMode}
            onEnSubModeChange={(mode) => {
              setPrefs((p) => ({ ...p, enSubMode: mode }));
              setActiveSessionId(null);
              setActiveTopicLabel('');
              setIeltsReport(null);
              setMessages([]);
              setPart2Draft('');
            }}
            jaSubMode={jaSubMode}
            onJaSubModeChange={(mode) => {
              setJaSubMode(mode);
              if (mode === 'topic') setActiveRoleplay(null);
            }}
            jaPoliteness={prefs.jaPoliteness}
            onJaPolitenessChange={(tone) => setPrefs((p) => ({ ...p, jaPoliteness: tone }))}
            activeIeltsPart={activeIeltsPart}
            activeRoleplay={activeRoleplay}
            showTranslation={prefs.showTranslation}
            showFurigana={prefs.showFurigana}
            messages={messages}
            activeTopicLabel={activeTopicLabel}
            isLoadingAi={isLoadingAi}
            otterMood={otterMood}
            playbackStatus={voicePlayer.status}
            activeClipId={voicePlayer.activeId}
            speechRate={prefs.speechRate}
            onSpeak={voicePlayer.speak}
            onStopSpeak={voicePlayer.stop}
            onStartIeltsPart={(part) => {
              setActiveIeltsPart(part);
              const labelMap: Record<IeltsPart, string> = {
                part1: '雅思 Part 1 生活快問快答',
                part2: '雅思 Part 2 一分鐘主題獨白',
                part3: '雅思 Part 3 深度觀點討論',
                random: '雅思隨機實戰考題',
              };
              const actualPart: IeltsPart =
                part === 'random'
                  ? (['part1', 'part2', 'part3'][Math.floor(Math.random() * 3)] as IeltsPart)
                  : part;
              void startSpeakingSession({
                language: 'en',
                enSubMode: 'ielts',
                ieltsPart: actualPart,
                jaPoliteness: prefs.jaPoliteness,
                topicPrompt: labelMap[part],
                displayLabel: labelMap[part],
              });
            }}
            onStartTopic={(topicPrompt, displayLabel) => {
              void startSpeakingSession({
                language: prefs.language,
                enSubMode: prefs.language === 'en' ? 'interest' : prefs.enSubMode,
                jaPoliteness: prefs.jaPoliteness,
                topicPrompt,
                displayLabel,
                roleplayScenario: null,
              });
            }}
            onStartRoleplay={(scenario) => {
              setPrefs((p) => ({ ...p, jaPoliteness: scenario.recommendedTone }));
              void startSpeakingSession({
                language: 'ja',
                enSubMode: prefs.enSubMode,
                jaPoliteness: scenario.recommendedTone,
                topicPrompt: scenario.title,
                displayLabel: scenario.title,
                roleplayScenario: scenario,
              });
            }}
            onQuickHintSelect={(hint) => {
              setChatDraft((prev) => (prev ? `${prev} ${hint}` : hint));
              setShowTextComposer(true);
            }}
            onSendMessageToClinic={handleSendMessageToClinic}
            isPhraseSaved={isPhraseSaved}
            onToggleSavePhrase={handleToggleSavePhrase}
            ieltsReport={ieltsReport}
            isGeneratingReport={isGeneratingReport}
            onGenerateIeltsReport={() => void handleGenerateIeltsReport()}
            onCloseIeltsReport={() => setIeltsReport(null)}
            isListening={speechInput.isListening && voiceTarget === 'part2'}
            onStartVoice={() => startVoiceFor('part2')}
            onStopVoice={() => speechInput.stop()}
            part2Draft={
              speechInput.isListening && voiceTarget === 'part2' && speechInput.interimText
                ? [part2Draft, speechInput.interimText].filter(Boolean).join(' ')
                : part2Draft
            }
            onPart2DraftChange={setPart2Draft}
            onSubmitPart2Monologue={(mono) => void sendUserReply(mono, true)}
          />
        ) : (
          <GrammarClinic
            language={prefs.language}
            jaPoliteness={prefs.jaPoliteness}
            onJaPolitenessChange={(tone) => setPrefs((p) => ({ ...p, jaPoliteness: tone }))}
            showFurigana={prefs.showFurigana}
            speechRate={prefs.speechRate}
            playbackStatus={voicePlayer.status}
            activeClipId={voicePlayer.activeId}
            onSpeak={voicePlayer.speak}
            onStopSpeak={voicePlayer.stop}
            isListening={speechInput.isListening}
            isTranscribing={speechInput.isTranscribing}
            interimText={speechInput.interimText}
            voiceTarget={voiceTarget === 'part2' ? 'chat' : voiceTarget}
            onStartClinicInputVoice={() => startVoiceFor('clinic_input')}
            onStartShadowVoice={() => {
              setShadowSpokenText('');
              startVoiceFor('clinic_shadow');
            }}
            onStopVoice={() => speechInput.stop()}
            inputDraft={clinicInput}
            onInputDraftChange={setClinicInput}
            isDiagnosing={isDiagnosing}
            currentResult={currentDiagnostic}
            shadowSpokenText={shadowSpokenText}
            onDiagnose={(t) => void handleDiagnose(t)}
            history={diagnostics}
            onSelectHistory={(item) => {
              setCurrentDiagnostic(item);
              setClinicInput(item.inputText);
              setShadowSpokenText('');
            }}
            onDeleteHistory={(id) => void handleDeleteDiagnostic(id)}
            isPhraseSaved={isPhraseSaved}
            onToggleSavePhrase={handleToggleSavePhrase}
          />
        )}
      </main>

      {/* BOTTOM THUMB-FRIENDLY ONE-HANDED DOCK (Speaking Room) */}
      {activeTab === 'practice' && (
        <div className="fixed bottom-0 left-0 right-0 z-30 bg-[#fcfaf5]/95 backdrop-blur-md border-t border-[#e5d9c8] pb-safe">
          <div className="max-w-3xl mx-auto px-3.5 sm:px-5 pt-2 space-y-2">
            {/* Live voice listening interim banner */}
            {speechInput.isListening && voiceTarget === 'chat' && (
              <div className="rounded-2xl bg-[#fff4ec] border border-[#e8c6ae] px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-[#8d4924]">
                <div className="min-w-0 flex-1 truncate">
                  <span className="font-mono-num font-semibold mr-2">
                    {formatSec(speechInput.recordingSeconds)}
                  </span>
                  <span>
                    {speechInput.interimText
                      ? speechInput.interimText
                      : prefs.inputMode === 'record' || !speechInput.liveSupported
                        ? prefs.autoSendVoice
                          ? '免持錄音中，說完點一下將自動轉寫並送出...'
                          : 'AI 錄音中，說完再點一次麥克風精準轉寫...'
                        : prefs.autoSendVoice
                          ? '聆聽中，說完停頓 2.5 秒自動送出（或點擊立即送出）...'
                          : '正在即時聆聽，說完停頓一下自動完成...'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => speechInput.cancel()}
                  className="text-xs font-semibold underline shrink-0"
                >
                  取消
                </button>
              </div>
            )}

            {/* Collapsible / Editable text composer */}
            {(showTextComposer || chatDraft.trim().length > 0) && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendUserReply(chatDraft, false);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  placeholder={
                    prefs.language === 'en'
                      ? '微調語音文字，或直接打英文回覆...'
                      : '微調語音文字，或直接輸入日文回覆...'
                  }
                  className="flex-1 min-w-0 min-h-[44px] rounded-2xl bg-white border border-[#dfd1be] px-3.5 text-sm text-[#3d2c24] placeholder:text-[#786357]/75 focus:outline-none focus:ring-2 focus:ring-[#4a7c8c]/35"
                />
                <button
                  type="submit"
                  disabled={!chatDraft.trim() || isLoadingAi}
                  aria-label="送出回覆"
                  className="min-h-[44px] px-4 rounded-2xl bg-[#4a7c8c] text-white text-sm font-semibold hover:bg-[#386270] disabled:opacity-45 inline-flex items-center gap-1.5 shrink-0 transition-colors"
                >
                  <Send className="w-4 h-4" />
                  <span>送出</span>
                </button>
              </form>
            )}

            {/* Primary Thumb Controls Row */}
            <div className="flex items-center justify-between gap-1.5 sm:gap-2">
              {/* Left: Keyboard + Input engine + Hands-free Auto-Send toggle */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowTextComposer((v) => !v)}
                  aria-label="切換文字輸入框"
                  aria-pressed={showTextComposer}
                  className={`min-w-[40px] min-h-[42px] rounded-xl border inline-flex items-center justify-center transition-colors ${
                    showTextComposer
                      ? 'bg-[#3d2c24] border-[#3d2c24] text-white'
                      : 'bg-[#f3eadc] border-[#e5d9c8] text-[#3d2c24] hover:bg-[#eadcc8]'
                  }`}
                >
                  <Keyboard className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setPrefs((p) => ({ ...p, autoSendVoice: !p.autoSendVoice }))}
                  aria-pressed={prefs.autoSendVoice}
                  title="開啟後，語音說完會直接自動送出，適合通勤免持練習"
                  className={`min-h-[42px] px-2 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                    prefs.autoSendVoice
                      ? 'bg-[#c97a4b] border-[#c97a4b] text-white'
                      : 'bg-[#f3eadc] border-[#e5d9c8] text-[#786357] hover:text-[#3d2c24]'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">自動送出</span>
                  <span className="sm:hidden">免持</span>
                </button>

                {speechInput.liveSupported && (
                  <button
                    type="button"
                    onClick={() =>
                      setPrefs((p) => ({
                        ...p,
                        inputMode: (p.inputMode === 'live' ? 'record' : 'live') as InputMode,
                      }))
                    }
                    title="切換即時語音辨識或 AI 精準錄音轉寫"
                    className="hidden sm:inline-flex items-center min-h-[42px] px-2.5 rounded-xl bg-[#f3eadc] border border-[#e5d9c8] text-[11px] font-semibold text-[#3d2c24] hover:bg-[#eadcc8] transition-colors whitespace-nowrap"
                  >
                    {prefs.inputMode === 'live' ? '即時辨識' : 'AI 錄音'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setPrefs((p) => ({
                      ...p,
                      voiceEngine: (p.voiceEngine === 'fast' ? 'natural' : 'fast') as VoiceEngine,
                    }))
                  }
                  title="極速語音：0 秒立刻開口（瀏覽器人聲）；自然人聲：Gemini 真人感語音"
                  className="hidden sm:inline-flex items-center min-h-[42px] px-2.5 rounded-xl bg-[#f3eadc] border border-[#e5d9c8] text-[11px] font-semibold text-[#3d2c24] hover:bg-[#eadcc8] transition-colors whitespace-nowrap"
                >
                  {prefs.voiceEngine === 'fast' ? '極速語音' : '自然人聲'}
                </button>
              </div>

              {/* Center: Big Thumb-Friendly Round Microphone Button */}
              <button
                type="button"
                disabled={isLoadingAi || speechInput.isTranscribing}
                onClick={() => startVoiceFor('chat')}
                aria-label={
                  speechInput.isListening && voiceTarget === 'chat'
                    ? '停止收音'
                    : '點擊開口說'
                }
                className={`min-h-[52px] px-5 sm:px-6 rounded-full font-semibold text-sm text-white shadow-md inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-all disabled:opacity-50 whitespace-nowrap ${
                  speechInput.isListening && voiceTarget === 'chat'
                    ? 'bg-[#c97a4b] shadow-[#c97a4b]/25'
                    : prefs.language === 'ja'
                      ? 'bg-[#5e8b73] hover:bg-[#48705b] shadow-[#5e8b73]/20'
                      : 'bg-[#4a7c8c] hover:bg-[#386270] shadow-[#4a7c8c]/20'
                }`}
              >
                {speechInput.isTranscribing && voiceTarget === 'chat' ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>轉寫中</span>
                  </>
                ) : speechInput.isListening && voiceTarget === 'chat' ? (
                  <>
                    <Square className="w-4 h-4 fill-current" />
                    <span>{prefs.autoSendVoice ? '說完送出' : '說完了'}</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-5 h-5" />
                    <span>開口說</span>
                  </>
                )}
              </button>

              {/* Right: Speed Selector Capsule */}
              <div
                role="group"
                aria-label="語音朗讀速度"
                className="flex items-center p-0.5 rounded-xl bg-[#f3eadc] border border-[#e5d9c8]"
              >
                {SPEECH_RATES.map((r) => {
                  const active = prefs.speechRate === r.value;
                  return (
                    <button
                      key={r.value}
                      type="button"
                      title={r.label}
                      onClick={() => setPrefs((p) => ({ ...p, speechRate: r.value as SpeechRate }))}
                      className={`min-h-[38px] px-1.5 sm:px-2.5 rounded-lg font-mono-num text-[11px] font-semibold transition-all whitespace-nowrap ${
                        active
                          ? 'bg-white text-[#3d2c24] shadow-xs'
                          : 'text-[#786357] hover:text-[#3d2c24]'
                      }`}
                    >
                      {r.short}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mobile compact row for Live vs AI Record & Fast vs Natural Voice */}
            <div className="sm:hidden flex items-center justify-center gap-3 text-[11px] text-[#786357] pb-0.5 flex-wrap">
              {speechInput.liveSupported && (
                <button
                  type="button"
                  onClick={() =>
                    setPrefs((p) => ({
                      ...p,
                      inputMode: (p.inputMode === 'live' ? 'record' : 'live') as InputMode,
                    }))
                  }
                  className="underline decoration-[#d5c5b0] underline-offset-4"
                >
                  收音：{prefs.inputMode === 'live' ? '即時辨識' : 'AI 錄音'}
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setPrefs((p) => ({
                    ...p,
                    voiceEngine: (p.voiceEngine === 'fast' ? 'natural' : 'fast') as VoiceEngine,
                  }))
                }
                className="underline decoration-[#d5c5b0] underline-offset-4"
              >
                語音：{prefs.voiceEngine === 'fast' ? '極速（0秒開口）' : '自然人聲（AI）'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HISTORY, POCKET PHRASEBOOK & CLOUD SYNC DRAWER */}
      <HistoryDrawer
        open={drawerOpen}
        initialTab={drawerInitialTab}
        onClose={() => setDrawerOpen(false)}
        user={user}
        authLoading={authLoading}
        syncError={syncError}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
        sessions={sessions}
        activeSessionId={activeSessionId}
        onSelectSession={(s) => void handleSelectSession(s)}
        onNewSession={() => {
          voicePlayer.stop();
          speechInput.cancel();
          setActiveSessionId(null);
          setActiveTopicLabel('');
          setActiveRoleplay(null);
          setIeltsReport(null);
          setMessages([]);
          setPart2Draft('');
        }}
        onDeleteSession={(id) => void handleDeleteSession(id)}
        phrases={savedPhrases}
        onDeletePhrase={handleDeletePhrase}
        showFurigana={prefs.showFurigana}
        speechRate={prefs.speechRate}
        playbackStatus={voicePlayer.status}
        onSpeak={voicePlayer.speak}
        onStopSpeak={voicePlayer.stop}
      />
    </div>
  );
}
