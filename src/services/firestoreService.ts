import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';

function requireDb(): Firestore {
  if (!db) {
    throw new Error('Firebase Firestore is not configured.');
  }
  return db;
}
import type {
  ChatMessage,
  CueCard,
  DiagnosticKeyPoint,
  FuriganaSegment,
  GrammarDiagnostic,
  IeltsPart,
  IeltsUpgrade,
  JaPoliteness,
  PracticeSession,
  SavedPhrase,
  UserPreferences,
} from '../types';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || `id_${Date.now()}`;
}

function sanitizeFurigana(items?: FuriganaSegment[]): FuriganaSegment[] | undefined {
  if (!Array.isArray(items) || items.length === 0) return undefined;
  return items.slice(0, 260).map((seg) => {
    const clean: FuriganaSegment = { t: String(seg.t || '').slice(0, 80) };
    if (seg.r && String(seg.r).trim()) {
      clean.r = String(seg.r).trim().slice(0, 80);
    }
    return clean;
  });
}

function sanitizeUpgrades(items?: IeltsUpgrade[]): IeltsUpgrade[] | undefined {
  if (!Array.isArray(items) || items.length === 0) return undefined;
  return items.slice(0, 6).map((u) => ({
    original: String(u.original || '').slice(0, 240),
    upgrade: String(u.upgrade || '').slice(0, 280),
    note: String(u.note || '').slice(0, 280),
  }));
}

function sanitizeCueCard(card?: CueCard): CueCard | undefined {
  if (!card) return undefined;
  return {
    topic: String(card.topic || '').slice(0, 140),
    prompt: String(card.prompt || '').slice(0, 400),
    bullets: Array.isArray(card.bullets)
      ? card.bullets.slice(0, 6).map((b) => String(b).slice(0, 200))
      : [],
  };
}

function sanitizeKeyPoints(points?: DiagnosticKeyPoint[]): DiagnosticKeyPoint[] {
  if (!Array.isArray(points)) return [];
  return points.slice(0, 5).map((p) => ({
    label: String(p.label || '').slice(0, 60),
    tip: String(p.tip || '').slice(0, 300),
  }));
}

export async function loadUserPreferences(uid: string): Promise<UserPreferences | null> {
  const path = `users/${uid}/preferences/settings`;
  try {
    const snap = await getDoc(doc(requireDb(), 'users', uid, 'preferences', 'settings'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      language: d.language === 'ja' ? 'ja' : 'en',
      enSubMode: d.enSubMode === 'interest' ? 'interest' : 'ielts',
      jaPoliteness: d.jaPoliteness === 'casual' ? 'casual' : 'polite',
      showTranslation: typeof d.showTranslation === 'boolean' ? d.showTranslation : true,
      showFurigana: typeof d.showFurigana === 'boolean' ? d.showFurigana : true,
      speechRate: [0.8, 0.9, 1.0, 1.15].includes(Number(d.speechRate))
        ? (Number(d.speechRate) as UserPreferences['speechRate'])
        : 0.9,
      inputMode: d.inputMode === 'record' ? 'record' : 'live',
      voiceEngine: 'fast',
      autoSendVoice: typeof d.autoSendVoice === 'boolean' ? d.autoSendVoice : true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserPreferences(uid: string, prefs: UserPreferences): Promise<void> {
  const path = `users/${uid}/preferences/settings`;
  try {
    await setDoc(doc(requireDb(), 'users', uid, 'preferences', 'settings'), {
      userId: uid,
      language: prefs.language,
      enSubMode: prefs.enSubMode,
      jaPoliteness: prefs.jaPoliteness,
      showTranslation: prefs.showTranslation,
      showFurigana: prefs.showFurigana,
      speechRate: prefs.speechRate,
      inputMode: prefs.inputMode,
      autoSendVoice: prefs.autoSendVoice,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listUserSessions(uid: string): Promise<PracticeSession[]> {
  const path = `users/${uid}/sessions`;
  try {
    const q = query(
      collection(requireDb(), 'users', uid, 'sessions'),
      where('userId', '==', uid),
      orderBy('updatedAt', 'desc'),
      orderBy(documentId(), 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        title: String(d.title || '練習對話'),
        language: d.language === 'ja' ? 'ja' : 'en',
        mode: d.mode === 'interest' || d.mode === 'ja_daily' ? d.mode : 'ielts',
        ieltsPart: d.ieltsPart as IeltsPart | undefined,
        jaPoliteness: d.jaPoliteness as JaPoliteness | undefined,
        topic: String(d.topic || ''),
        messageCount: Number(d.messageCount || 0),
        createdAt: toMillis(d.createdAt),
        updatedAt: toMillis(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createUserSession(
  uid: string,
  session: Omit<PracticeSession, 'createdAt' | 'updatedAt'>
): Promise<void> {
  const safeId = sanitizeId(session.id);
  const path = `users/${uid}/sessions/${safeId}`;
  try {
    const payload: Record<string, unknown> = {
      userId: uid,
      title: session.title.trim().slice(0, 120) || '口說練習',
      language: session.language,
      mode: session.mode,
      topic: session.topic.trim().slice(0, 120),
      messageCount: Math.max(0, Math.min(500, Math.floor(session.messageCount))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (session.ieltsPart) payload.ieltsPart = session.ieltsPart.slice(0, 20);
    if (session.jaPoliteness) payload.jaPoliteness = session.jaPoliteness.slice(0, 20);
    await setDoc(doc(requireDb(), 'users', uid, 'sessions', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSessionMessageCount(
  uid: string,
  sessionId: string,
  messageCount: number
): Promise<void> {
  const safeId = sanitizeId(sessionId);
  const path = `users/${uid}/sessions/${safeId}`;
  try {
    await updateDoc(doc(requireDb(), 'users', uid, 'sessions', safeId), {
      messageCount: Math.max(0, Math.min(500, Math.floor(messageCount))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserSession(uid: string, sessionId: string): Promise<void> {
  const safeId = sanitizeId(sessionId);
  const path = `users/${uid}/sessions/${safeId}`;
  try {
    const store = requireDb();
    const msgQuery = query(
      collection(store, 'users', uid, 'sessions', safeId, 'messages'),
      where('userId', '==', uid),
      limit(100)
    );
    const msgs = await getDocs(msgQuery);
    const batch = writeBatch(store);
    msgs.docs.forEach((m) => batch.delete(m.ref));
    batch.delete(doc(store, 'users', uid, 'sessions', safeId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listSessionMessages(uid: string, sessionId: string): Promise<ChatMessage[]> {
  const safeId = sanitizeId(sessionId);
  const path = `users/${uid}/sessions/${safeId}/messages`;
  try {
    const q = query(
      collection(requireDb(), 'users', uid, 'sessions', safeId, 'messages'),
      where('userId', '==', uid),
      orderBy('createdAt', 'asc'),
      orderBy(documentId(), 'asc'),
      limit(80)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        role: d.role === 'assistant' ? 'assistant' : 'user',
        text: String(d.text || ''),
        translationZh: d.translationZh ? String(d.translationZh) : undefined,
        furigana: Array.isArray(d.furigana) ? (d.furigana as FuriganaSegment[]) : undefined,
        ieltsUpgrades: Array.isArray(d.ieltsUpgrades) ? (d.ieltsUpgrades as IeltsUpgrade[]) : undefined,
        cueCard: d.cueCard ? (d.cueCard as CueCard) : undefined,
        otterMood: d.otterMood,
        quickHints: Array.isArray(d.quickHints) ? (d.quickHints as string[]) : undefined,
        missionTipZh: d.missionTipZh ? String(d.missionTipZh) : undefined,
        missionDone: typeof d.missionDone === 'boolean' ? d.missionDone : undefined,
        createdAt: toMillis(d.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addSessionMessage(
  uid: string,
  sessionId: string,
  message: ChatMessage
): Promise<void> {
  const safeSessionId = sanitizeId(sessionId);
  const safeMsgId = sanitizeId(message.id);
  const path = `users/${uid}/sessions/${safeSessionId}/messages/${safeMsgId}`;
  try {
    const payload: Record<string, unknown> = {
      userId: uid,
      sessionId: safeSessionId,
      role: message.role,
      text: message.text.trim().slice(0, 4000) || ' ',
      createdAt: serverTimestamp(),
    };
    if (message.translationZh) payload.translationZh = message.translationZh.slice(0, 4000);
    const cleanFuri = sanitizeFurigana(message.furigana);
    if (cleanFuri) payload.furigana = cleanFuri;
    const cleanUpgrades = sanitizeUpgrades(message.ieltsUpgrades);
    if (cleanUpgrades) payload.ieltsUpgrades = cleanUpgrades;
    const cleanCue = sanitizeCueCard(message.cueCard);
    if (cleanCue) payload.cueCard = cleanCue;
    if (message.otterMood) payload.otterMood = message.otterMood.slice(0, 32);
    if (Array.isArray(message.quickHints) && message.quickHints.length > 0) {
      payload.quickHints = message.quickHints.slice(0, 4).map((h) => String(h).slice(0, 160));
    }
    if (message.missionTipZh) payload.missionTipZh = message.missionTipZh.slice(0, 400);
    if (typeof message.missionDone === 'boolean') payload.missionDone = message.missionDone;
    await setDoc(doc(requireDb(), 'users', uid, 'sessions', safeSessionId, 'messages', safeMsgId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listDiagnostics(uid: string): Promise<GrammarDiagnostic[]> {
  const path = `users/${uid}/diagnostics`;
  try {
    const q = query(
      collection(requireDb(), 'users', uid, 'diagnostics'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      orderBy(documentId(), 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        language: d.language === 'ja' ? 'ja' : 'en',
        jaPoliteness: d.jaPoliteness as JaPoliteness | undefined,
        inputText: String(d.inputText || ''),
        correctedText: String(d.correctedText || ''),
        correctedFurigana: Array.isArray(d.correctedFurigana)
          ? (d.correctedFurigana as FuriganaSegment[])
          : undefined,
        upgradedText: String(d.upgradedText || ''),
        upgradedFurigana: Array.isArray(d.upgradedFurigana)
          ? (d.upgradedFurigana as FuriganaSegment[])
          : undefined,
        explanationZh: String(d.explanationZh || ''),
        keyPoints: Array.isArray(d.keyPoints) ? (d.keyPoints as DiagnosticKeyPoint[]) : [],
        shadowScore: typeof d.shadowScore === 'number' ? d.shadowScore : undefined,
        createdAt: toMillis(d.createdAt),
        updatedAt: toMillis(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveDiagnosticRecord(uid: string, item: GrammarDiagnostic): Promise<void> {
  const safeId = sanitizeId(item.id);
  const path = `users/${uid}/diagnostics/${safeId}`;
  try {
    const payload: Record<string, unknown> = {
      userId: uid,
      language: item.language,
      inputText: item.inputText.trim().slice(0, 2000),
      correctedText: item.correctedText.trim().slice(0, 2000),
      upgradedText: item.upgradedText.trim().slice(0, 2000),
      explanationZh: item.explanationZh.trim().slice(0, 3000),
      keyPoints: sanitizeKeyPoints(item.keyPoints),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (item.jaPoliteness) payload.jaPoliteness = item.jaPoliteness.slice(0, 20);
    const cf = sanitizeFurigana(item.correctedFurigana);
    if (cf) payload.correctedFurigana = cf;
    const uf = sanitizeFurigana(item.upgradedFurigana);
    if (uf) payload.upgradedFurigana = uf;
    if (typeof item.shadowScore === 'number') {
      payload.shadowScore = Math.max(0, Math.min(100, Math.round(item.shadowScore)));
    }
    await setDoc(doc(requireDb(), 'users', uid, 'diagnostics', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDiagnosticShadowScore(
  uid: string,
  diagnosticId: string,
  shadowScore: number
): Promise<void> {
  const safeId = sanitizeId(diagnosticId);
  const path = `users/${uid}/diagnostics/${safeId}`;
  try {
    await updateDoc(doc(requireDb(), 'users', uid, 'diagnostics', safeId), {
      shadowScore: Math.max(0, Math.min(100, Math.round(shadowScore))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDiagnosticRecord(uid: string, diagnosticId: string): Promise<void> {
  const safeId = sanitizeId(diagnosticId);
  const path = `users/${uid}/diagnostics/${safeId}`;
  try {
    await deleteDoc(doc(requireDb(), 'users', uid, 'diagnostics', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listSavedPhrases(uid: string): Promise<SavedPhrase[]> {
  const path = `users/${uid}/phrases`;
  try {
    const q = query(
      collection(requireDb(), 'users', uid, 'phrases'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      orderBy(documentId(), 'desc'),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        language: d.language === 'ja' ? 'ja' : 'en',
        phrase: String(d.phrase || ''),
        furigana: Array.isArray(d.furigana) ? (d.furigana as FuriganaSegment[]) : undefined,
        original: d.original ? String(d.original) : undefined,
        noteZh: String(d.noteZh || ''),
        source: d.source === 'clinic' || d.source === 'roleplay' ? d.source : 'ielts',
        createdAt: toMillis(d.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function savePhraseRecord(uid: string, item: SavedPhrase): Promise<void> {
  const safeId = sanitizeId(item.id);
  const path = `users/${uid}/phrases/${safeId}`;
  try {
    const payload: Record<string, unknown> = {
      userId: uid,
      language: item.language,
      phrase: item.phrase.trim().slice(0, 600),
      noteZh: item.noteZh.trim().slice(0, 1000) || '收藏好句',
      source: item.source,
      createdAt: serverTimestamp(),
    };
    const furi = sanitizeFurigana(item.furigana);
    if (furi) payload.furigana = furi;
    if (item.original && item.original.trim()) {
      payload.original = item.original.trim().slice(0, 600);
    }
    await setDoc(doc(requireDb(), 'users', uid, 'phrases', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deletePhraseRecord(uid: string, phraseId: string): Promise<void> {
  const safeId = sanitizeId(phraseId);
  const path = `users/${uid}/phrases/${safeId}`;
  try {
    await deleteDoc(doc(requireDb(), 'users', uid, 'phrases', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

