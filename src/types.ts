export type Language = 'en' | 'ja';
export type EnSubMode = 'ielts' | 'interest';
export type JaSubMode = 'topic' | 'roleplay';
export type IeltsPart = 'part1' | 'part2' | 'part3' | 'random';
export type JaPoliteness = 'polite' | 'casual';
export type SpeechRate = 0.8 | 0.9 | 1.0 | 1.15;
export type InputMode = 'live' | 'record';
export type VoiceEngine = 'fast' | 'natural';
export type ActiveTab = 'practice' | 'clinic';
export type OtterMood = 'idle' | 'listening' | 'thinking' | 'speaking' | 'celebrate';

export interface FuriganaSegment {
  t: string;
  r?: string;
}

export interface IeltsUpgrade {
  original: string;
  upgrade: string;
  note: string;
}

export interface CueCard {
  topic: string;
  prompt: string;
  bullets: string[];
}

export interface JaRoleplayScenario {
  id: string;
  title: string;
  settingZh: string;
  roleZh: string;
  missionZh: string;
  recommendedTone: JaPoliteness;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  translationZh?: string;
  furigana?: FuriganaSegment[];
  ieltsUpgrades?: IeltsUpgrade[];
  cueCard?: CueCard;
  otterMood?: 'happy' | 'curious' | 'encouraging' | 'celebrate';
  quickHints?: string[];
  missionTipZh?: string;
  missionDone?: boolean;
  createdAt: number;
}

export interface PracticeSession {
  id: string;
  title: string;
  language: Language;
  mode: 'ielts' | 'interest' | 'ja_daily';
  ieltsPart?: IeltsPart;
  jaPoliteness?: JaPoliteness;
  topic: string;
  messageCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface DiagnosticKeyPoint {
  label: string;
  tip: string;
}

export interface GrammarDiagnostic {
  id: string;
  language: Language;
  jaPoliteness?: JaPoliteness;
  inputText: string;
  correctedText: string;
  correctedFurigana?: FuriganaSegment[];
  upgradedText: string;
  upgradedFurigana?: FuriganaSegment[];
  explanationZh: string;
  keyPoints: DiagnosticKeyPoint[];
  shadowScore?: number;
  createdAt: number;
  updatedAt: number;
}

export interface SavedPhrase {
  id: string;
  language: Language;
  phrase: string;
  furigana?: FuriganaSegment[];
  original?: string;
  noteZh: string;
  source: 'ielts' | 'clinic' | 'roleplay';
  createdAt: number;
}

export interface IeltsSummaryDimension {
  nameZh: string;
  scoreLabel: string;
  feedbackZh: string;
}

export interface IeltsSummaryReport {
  estimatedBand: string;
  overallPraiseZh: string;
  dimensions: IeltsSummaryDimension[];
  nextFocusZh: string;
  powerPhrases: Array<{ phrase: string; meaningZh: string }>;
}

export interface UserPreferences {
  language: Language;
  enSubMode: EnSubMode;
  jaPoliteness: JaPoliteness;
  showTranslation: boolean;
  showFurigana: boolean;
  speechRate: SpeechRate;
  inputMode: InputMode;
  voiceEngine: VoiceEngine;
  autoSendVoice: boolean;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  language: 'en',
  enSubMode: 'ielts',
  jaPoliteness: 'polite',
  showTranslation: true,
  showFurigana: true,
  speechRate: 0.9,
  inputMode: 'live',
  voiceEngine: 'fast',
  autoSendVoice: true,
};

export const SPEECH_RATES: Array<{ value: SpeechRate; label: string; short: string }> = [
  { value: 0.8, label: '稍慢', short: '0.8x' },
  { value: 0.9, label: '自然偏慢', short: '0.9x' },
  { value: 1.0, label: '原速', short: '1.0x' },
  { value: 1.15, label: '挑戰', short: '1.15x' },
];

export const IELTS_PART_OPTIONS: Array<{ id: IeltsPart; label: string; sub: string }> = [
  { id: 'part1', label: 'Part 1', sub: '生活快問快答' },
  { id: 'part2', label: 'Part 2', sub: '1+2 分鐘獨白' },
  { id: 'part3', label: 'Part 3', sub: '深度觀點討論' },
  { id: 'random', label: '隨機考題', sub: '驚喜實戰' },
];

export const EN_INTEREST_TOPICS: Array<{ id: string; label: string; promptTopic: string }> = [
  { id: 'taylor', label: 'Taylor Swift', promptTopic: 'Taylor Swift albums, eras, lyrics, and concert memories' },
  { id: 'drawing', label: '動漫人物繪畫', promptTopic: 'Drawing anime characters, art styles, sketching habits, and creative inspiration' },
  { id: 'anime', label: '日本動漫', promptTopic: 'Favorite Japanese anime series, memorable characters, and soundtracks' },
  { id: 'travel', label: '自由行旅遊', promptTopic: 'Independent solo or friend travel, itinerary planning, and hidden café gems' },
  { id: 'counseling', label: '諮商心理日常', promptTopic: 'College life as a counseling psychology major, empathy, and everyday self-care' },
  { id: 'surprise', label: '隨機驚喜話題', promptTopic: 'A fun surprise topic mixing college life, music, art, or travel' },
];

export const JA_TOPICS: Array<{ id: string; label: string; promptTopic: string }> = [
  { id: 'jp-travel', label: '日本自由行', promptTopic: '日本自由行（カフェ巡り、電車移動、おすすめの街歩き）' },
  { id: 'jp-anime', label: '最新動畫', promptTopic: '最近ハマっている日本のアニメや好きなキャラクターの話' },
  { id: 'jp-jpop', label: 'J-POP 日文歌', promptTopic: '好きな日本の歌・J-POPアーティスト・カラオケで歌いたい曲' },
  { id: 'jp-art', label: '繪畫創作', promptTopic: 'アニメキャラのイラストを描くこと、好きな画風や創作の楽しみ' },
  { id: 'jp-surprise', label: '隨機話題', promptTopic: '日本の大学生らしい日常や旅行・推し活のランダムな楽しい話題' },
];

export const JA_ROLEPLAY_SCENARIOS: JaRoleplayScenario[] = [
  {
    id: 'rp-cafe',
    title: '下北澤咖啡廳點單',
    settingZh: '東京下北澤巷弄裡的文青木質風咖啡廳',
    roleZh: '親切的日本年輕咖啡師',
    missionZh: '點一杯季節限定拿鐵、詢問可否換燕麥奶或少糖，並稱讚店裡氣氛。',
    recommendedTone: 'polite',
  },
  {
    id: 'rp-station',
    title: '新宿車站問路轉乘',
    settingZh: '人潮熱鬧的新宿站南口轉乘大廳',
    roleZh: '熱心的日本站務員',
    missionZh: '詢問往目標月台的轉乘路線與大約車程，確認沒錯後自然道謝。',
    recommendedTone: 'polite',
  },
  {
    id: 'rp-goods',
    title: '秋葉原動漫店找周邊',
    settingZh: '秋葉原人氣動漫專賣店的周邊櫃位',
    roleZh: '熟悉作品的動漫店店員',
    missionZh: '請店員幫忙找推角的壓克力立牌、詢問庫存或免稅門檻並完成購買。',
    recommendedTone: 'polite',
  },
  {
    id: 'rp-anime-friend',
    title: '日本同好聊本季新番',
    settingZh: '池袋主題咖啡廳裡剛認識的日本大二同好',
    roleZh: '同樣喜歡畫畫與看動畫的日本女大學生',
    missionZh: '用自然口吻安利一部最近的愛番、聊喜歡的畫風，並約下次逛展。',
    recommendedTone: 'casual',
  },
];
