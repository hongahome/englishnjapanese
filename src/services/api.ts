import type {
  CueCard,
  DiagnosticKeyPoint,
  EnSubMode,
  FuriganaSegment,
  IeltsPart,
  IeltsSummaryReport,
  IeltsUpgrade,
  JaPoliteness,
  JaRoleplayScenario,
  Language,
} from '../types';

export interface ChatApiRequest {
  language: Language;
  enSubMode: EnSubMode;
  ieltsPart?: IeltsPart;
  jaPoliteness: JaPoliteness;
  topic?: string;
  roleplayScenario?: Pick<JaRoleplayScenario, 'title' | 'settingZh' | 'roleZh' | 'missionZh'> | null;
  action: 'start' | 'reply' | 'part2_feedback';
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  userMessage?: string;
}

export interface ChatApiResponse {
  replyText: string;
  translationZh: string;
  furigana?: FuriganaSegment[];
  ieltsUpgrades?: IeltsUpgrade[];
  cueCard?: CueCard;
  otterMood?: 'happy' | 'curious' | 'encouraging' | 'celebrate';
  quickHints?: string[];
  missionTipZh?: string;
  missionDone?: boolean;
}

export interface DiagnoseApiResponse {
  correctedText: string;
  correctedFurigana?: FuriganaSegment[];
  upgradedText: string;
  upgradedFurigana?: FuriganaSegment[];
  explanationZh: string;
  keyPoints: DiagnosticKeyPoint[];
}

export async function requestChatReply(payload: ChatApiRequest): Promise<ChatApiResponse> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || '小水獺暫時連不上伺服器，請再試一次。');
  }
  return data as ChatApiResponse;
}

export async function requestIeltsSummary(payload: {
  topic: string;
  ieltsPart: IeltsPart;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
}): Promise<IeltsSummaryReport> {
  const res = await fetch('/api/ielts-summary', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || '無法產生雅思口說小結，請再試一次。');
  }
  return data as IeltsSummaryReport;
}

export async function requestGrammarDiagnosis(payload: {
  language: Language;
  jaPoliteness: JaPoliteness;
  inputText: string;
}): Promise<DiagnoseApiResponse> {
  const res = await fetch('/api/diagnose', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || '文法診斷暫時無法完成，請稍後再試。');
  }
  return data as DiagnoseApiResponse;
}

export async function requestTtsAudio(payload: {
  text: string;
  language: Language;
}): Promise<{ audioBase64: string; mimeType: string }> {
  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.audioBase64) {
    throw new Error(data.error || 'TTS failed');
  }
  return data as { audioBase64: string; mimeType: string };
}

export async function requestAudioTranscription(payload: {
  audioBase64: string;
  mimeType: string;
  language: Language;
}): Promise<{ transcript: string }> {
  const res = await fetch('/api/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || '語音轉寫失敗，請再錄一次或直接輸入文字。');
  }
  return data as { transcript: string };
}
