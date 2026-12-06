import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '18mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return key;
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client required for gemini-3.8-flash-lite-tts speechMetadata / speechConfig
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function getClient() {
  getApiKey();
  return ai;
}

function getTtsClient() {
  getApiKey();
  return ttsAi;
}

async function withRetry<T>(fn: () => Promise<T>, retries = 1): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = msg.includes('503') || msg.includes('500') || msg.includes('DEADLINE_EXCEEDED');
      if (!isTransient || i === retries) break;
      await new Promise((r) => setTimeout(r, 600 * (i + 1)));
    }
  }
  throw lastError;
}

let hydrogenQuotaCooldownUntil = 0;

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('quota');
}

function formatFriendlyGeminiError(err: unknown, fallback: string): { status: number; error: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('User location is not supported') || msg.includes('FAILED_PRECONDITION')) {
    return {
      status: 400,
      error: '伺服器所在地區不支援 Gemini API，請將 Render 區域改為美國（Oregon）重新部署。',
    };
  }
  if (isQuotaError(err)) {
    return {
      status: 429,
      error: '今日免費 API 額度已達上限，請稍後再試，或在 Google AI Studio 綁定計費以大幅提高每日額度。',
    };
  }
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      error: 'Gemini API 金鑰無效或權限不足，請檢查伺服器環境變數 GEMINI_API_KEY。',
    };
  }
  return { status: 500, error: fallback };
}

async function generateStructuredJson(params: {
  contents: unknown;
  systemInstruction: string;
  responseSchema: Record<string, unknown>;
}) {
  const client = getClient();
  const tryHydrogenFirst = Date.now() >= hydrogenQuotaCooldownUntil;

  if (tryHydrogenFirst) {
    try {
      return await withRetry(() =>
        client.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: params.contents as never,
          config: {
            systemInstruction: params.systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: params.responseSchema,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );
    } catch (err) {
      if (!isQuotaError(err)) throw err;
      hydrogenQuotaCooldownUntil = Date.now() + 15 * 60 * 1000;
      console.warn('[Gemini] gemini-4-hydrogen quota reached, falling back to gemini-3.1-flash-lite');
    }
  }

  return await withRetry(() =>
    client.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: params.contents as never,
      config: {
        systemInstruction: params.systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: params.responseSchema,
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      },
    })
  );
}

const furiganaItemSchema = {
  type: Type.OBJECT,
  properties: {
    t: { type: Type.STRING, description: 'Text segment (kanji compound or kana/punctuation).' },
    r: {
      type: Type.STRING,
      description: 'Hiragana reading ONLY when segment t contains Kanji; omit or empty string for pure kana/punctuation.',
    },
  },
  required: ['t'],
};

const chatResponseSchema = {
  type: Type.OBJECT,
  properties: {
    replyText: {
      type: Type.STRING,
      description: 'The spoken reply in target language (US English or Japanese). Plain natural speech, 2 to 3 sentences, no markdown formatting or asterisks.',
    },
    translationZh: {
      type: Type.STRING,
      description: 'Warm, natural Traditional Chinese (Taiwan) translation of replyText.',
    },
    furigana: {
      type: Type.ARRAY,
      description: 'Required ONLY when language is Japanese. Breaks replyText into exact contiguous segments whose concatenation equals replyText, attaching hiragana readings to kanji.',
      items: furiganaItemSchema,
    },
    ieltsUpgrades: {
      type: Type.ARRAY,
      description: 'Required when enSubMode is ielts. 2 to 3 Band 7.0+ natural paraphrases, idioms, or collocations tailored to the user reply or the current question.',
      items: {
        type: Type.OBJECT,
        properties: {
          original: { type: Type.STRING, description: 'Simple phrasing or idea from Shirley (or common Band 5.5 phrasing).' },
          upgrade: { type: Type.STRING, description: 'Band 7.0+ natural American English paraphrase or collocation.' },
          note: { type: Type.STRING, description: 'Brief Traditional Chinese tip on nuance or usage.' },
        },
        required: ['original', 'upgrade', 'note'],
      },
    },
    cueCard: {
      type: Type.OBJECT,
      description: 'Include ONLY when starting an IELTS Part 2 topic.',
      properties: {
        topic: { type: Type.STRING, description: 'Short Part 2 topic headline.' },
        prompt: { type: Type.STRING, description: 'Main "Describe a..." instruction.' },
        bullets: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Exactly 4 bullet points ("You should say: ...").',
        },
      },
      required: ['topic', 'prompt', 'bullets'],
    },
    otterMood: {
      type: Type.STRING,
      description: 'One of: happy, curious, encouraging, celebrate.',
    },
    quickHints: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '2 to 3 short natural starter phrases in the target language to help Shirley reply if needed.',
    },
    missionTipZh: {
      type: Type.STRING,
      description: 'Optional short Traditional Chinese mission hint or progress feedback ONLY during Japanese roleplay scenarios.',
    },
    missionDone: {
      type: Type.BOOLEAN,
      description: 'Set true ONLY during Japanese roleplay when Shirley has naturally completed her scenario mission goal.',
    },
  },
  required: ['replyText', 'translationZh', 'otterMood', 'quickHints'],
};

const ieltsSummarySchema = {
  type: Type.OBJECT,
  properties: {
    estimatedBand: {
      type: Type.STRING,
      description: 'Encouraging realistic estimated speaking band range based on the session transcript, e.g. "Band 6.5 – 7.0".',
    },
    overallPraiseZh: {
      type: Type.STRING,
      description: 'Warm 1-2 sentence overall encouragement in Traditional Chinese (Taiwan) highlighting what Shirley did well.',
    },
    dimensions: {
      type: Type.ARRAY,
      description: 'Exactly 4 IELTS speaking evaluation dimensions: Fluency & Coherence, Lexical Resource, Grammatical Range, and Naturalness.',
      items: {
        type: Type.OBJECT,
        properties: {
          nameZh: { type: Type.STRING, description: 'Dimension name in Traditional Chinese (e.g. 流暢度與連貫性).' },
          scoreLabel: { type: Type.STRING, description: 'Concise qualitative or band label (e.g. Band 7.0 / 表現亮眼).' },
          feedbackZh: { type: Type.STRING, description: '1-2 concise Traditional Chinese sentences with concrete feedback from her actual answers.' },
        },
        required: ['nameZh', 'scoreLabel', 'feedbackZh'],
      },
    },
    nextFocusZh: {
      type: Type.STRING,
      description: '1-2 concrete, actionable focus goals in Traditional Chinese for her next speaking practice.',
    },
    powerPhrases: {
      type: Type.ARRAY,
      description: '2 to 3 high-impact Band 7.0+ English phrases tailored to what Shirley tried to express in this session.',
      items: {
        type: Type.OBJECT,
        properties: {
          phrase: { type: Type.STRING, description: 'Natural Band 7.0+ American English phrase or sentence.' },
          meaningZh: { type: Type.STRING, description: 'Brief Traditional Chinese meaning and usage note.' },
        },
        required: ['phrase', 'meaningZh'],
      },
    },
  },
  required: ['estimatedBand', 'overallPraiseZh', 'dimensions', 'nextFocusZh', 'powerPhrases'],
};

const diagnoseResponseSchema = {
  type: Type.OBJECT,
  properties: {
    correctedText: {
      type: Type.STRING,
      description: 'Grammatically spotless version preserving Shirley’s original meaning closely. Plain text without markdown.',
    },
    correctedFurigana: {
      type: Type.ARRAY,
      description: 'Required ONLY for Japanese. Exact contiguous segments for correctedText with hiragana readings on kanji.',
      items: furiganaItemSchema,
    },
    upgradedText: {
      type: Type.STRING,
      description: 'Natural native upgrade (US native / IELTS Band 7.5+ for English, or natural everyday Japanese matching selected politeness). Plain text without markdown.',
    },
    upgradedFurigana: {
      type: Type.ARRAY,
      description: 'Required ONLY for Japanese. Exact contiguous segments for upgradedText with hiragana readings on kanji.',
      items: furiganaItemSchema,
    },
    explanationZh: {
      type: Type.STRING,
      description: 'Warm, concise Traditional Chinese (Taiwan) explanation highlighting 1 to 2 key grammar or naturalness adjustments that a college student understands immediately.',
    },
    keyPoints: {
      type: Type.ARRAY,
      description: '1 to 3 concise highlights.',
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING, description: 'Short label in Traditional Chinese (e.g. 時態調整, 助詞更自然).' },
          tip: { type: Type.STRING, description: 'One concise sentence explaining the fix.' },
        },
        required: ['label', 'tip'],
      },
    },
  },
  required: ['correctedText', 'upgradedText', 'explanationZh', 'keyPoints'],
};

function buildChatSystemInstruction(params: {
  language: 'en' | 'ja';
  enSubMode: 'ielts' | 'interest';
  ieltsPart?: string;
  jaPoliteness: 'polite' | 'casual';
  topic?: string;
  roleplayScenario?: {
    title: string;
    settingZh: string;
    roleZh: string;
    missionZh: string;
  } | null;
}): string {
  const shirleyProfile =
    'Student profile: Shirley, a Taiwanese sophomore college student majoring in Counseling Psychology. She loves Japanese anime, drawing anime characters, Taylor Swift, J-POP, and independent solo/friend travel.';

  if (params.language === 'en') {
    if (params.enSubMode === 'ielts') {
      return `You are Otter Coach, a warm, encouraging, professional IELTS Speaking Examiner speaking natural American English (en-US).
${shirleyProfile}
Mode: IELTS Speaking Practice (${params.ieltsPart || 'part1'}). Topic focus: ${params.topic || 'General IELTS'}.
Rules:
1. Keep every spoken reply natural, encouraging, and concise: strictly 2 to 3 sentences, plain spoken text with NO markdown, NO bullet symbols, NO emojis in replyText (so text-to-speech sounds completely natural).
2. Actively invite Shirley to elaborate with a clear, open-ended follow-up question matching the IELTS Part.
3. For Part 2 start: provide a realistic IELTS Part 2 cueCard object (topic, "Describe a..." prompt, and 4 concise bullets) AND a friendly 2-sentence examiner introduction telling her she has 1 minute to prepare and 2 minutes to speak.
4. For Part 2 after she finishes speaking: praise one specific thing she expressed well, give 1 natural examiner follow-up question, and populate ieltsUpgrades with 2-3 Band 7.0+ paraphrases/collocations directly upgrading her words.
5. Always provide 2-3 practical Band 7.0+ items in ieltsUpgrades and 2-3 short reply starter hints in quickHints.
6. Provide a warm, idiomatic Traditional Chinese (Taiwan) translation in translationZh.`;
    }
    return `You are Otter Buddy, a friendly American university student chatting casually with Shirley in natural everyday American English (en-US).
${shirleyProfile}
Mode: Interest Free Chat. Selected topic: ${params.topic || 'Surprise fun topic about her interests'}.
Rules:
1. Sound like a genuine college friend who also loves Taylor Swift, anime art, Japan travel, and psychology chats.
2. When starting a topic, proactively break the ice with an enthusiastic, relatable 2-3 sentence opener ending in an easy-to-answer question.
3. Keep replyText strictly 2 to 3 natural spoken sentences, plain text with NO markdown or emojis so voice playback is smooth.
4. Provide warm Traditional Chinese (Taiwan) translation in translationZh and 2-3 short natural English starter phrases in quickHints.
5. Leave ieltsUpgrades empty or omitted in Interest Free Chat mode.`;
  }

  const toneInstruction =
    params.jaPoliteness === 'casual'
      ? 'Use natural, warm casual Japanese (タメ口 / 同齡日本大學生朋友口吻, e.g., 〜だよ、〜かな、〜じゃん、〜って感じ！) suitable for chatting about anime, drawing, J-POP, and travel.'
      : 'Use warm, natural polite Japanese (です・ます体 / 親切禮貌體) suitable for travel, cafés, university seniors/new Japanese friends—friendly and authentic, never stiff textbook Japanese.';

  if (params.roleplayScenario) {
    return `You are roleplaying in Japanese for Shirley's JLPT N2 real-life Japan travel/social practice.
${shirleyProfile}
Scenario: ${params.roleplayScenario.title}
Setting: ${params.roleplayScenario.settingZh}
Your Role: ${params.roleplayScenario.roleZh}
Shirley's Mission: ${params.roleplayScenario.missionZh}
Tone rule: ${toneInstruction}
Rules:
1. Stay completely in character as ${params.roleplayScenario.roleZh}! Speak naturally like a real person in Japan (2 to 3 concise sentences, plain Japanese text with NO markdown, NO parentheses readings inside replyText, and NO emojis).
2. CRITICAL FOR FURIGANA: You MUST populate the "furigana" array so that concatenating all "t" values reproduces replyText EXACTLY character-for-character. Put every Kanji word or Kanji segment in its own item with its exact hiragana reading in "r".
3. Populate "missionTipZh" with a concise, friendly 1-sentence Traditional Chinese progress note or gentle next-step hint for Shirley.
4. Once Shirley has naturally accomplished her mission (${params.roleplayScenario.missionZh}), set "missionDone": true and "otterMood": "celebrate", and wrap up the interaction warmly in character! Otherwise set "missionDone": false.
5. Provide warm Traditional Chinese translation in translationZh and 2-3 practical Japanese reply starter phrases in quickHints.`;
  }

  return `You are Otter Friend (カワウソ先輩 / カワウソ友達), a friendly Japanese university conversation partner helping Shirley practice natural JLPT N2 everyday spoken Japanese.
${shirleyProfile}
Mode: Japanese N2 Everyday Natural Conversation. Topic: ${params.topic || 'Everyday Japan travel or anime chat'}.
Tone rule: ${toneInstruction}
Rules:
1. Focus on authentic spoken Japanese (hearing it naturally and replying smoothly), NOT stiff academic reading passages.
2. When starting a topic, proactively open the conversation with a fun, relatable 2-3 sentence icebreaker and an easy follow-up question.
3. Keep replyText strictly 2 to 3 natural spoken sentences in Japanese, plain text with NO markdown, NO parentheses readings inside replyText, and NO emojis.
4. CRITICAL FOR FURIGANA: You MUST populate the "furigana" array so that concatenating all "t" values reproduces replyText EXACTLY character-for-character. Put every Kanji word or Kanji segment in its own item with its exact hiragana reading in "r" (e.g., {"t":"旅行","r":"りょこう"}, {"t":"に"}, {"t":"行","r":"い"}, {"t":"きたい"}). Pure hiragana, katakana, numbers, and punctuation should have NO "r" or empty "r".
5. Provide warm, idiomatic Traditional Chinese (Taiwan) translation in translationZh and 2-3 short natural Japanese starter phrases matching the selected tone in quickHints.`;
}

app.post('/api/chat', async (req, res) => {
  try {
    const {
      language = 'en',
      enSubMode = 'ielts',
      ieltsPart = 'part1',
      jaPoliteness = 'polite',
      topic = '',
      roleplayScenario = null,
      action = 'reply',
      history = [],
      userMessage = '',
    } = req.body || {};

    if (!['en', 'ja'].includes(language)) {
      return res.status(400).json({ error: 'Invalid language parameter.' });
    }

    const safeScenario =
      roleplayScenario && typeof roleplayScenario === 'object' && roleplayScenario.title
        ? {
            title: String(roleplayScenario.title).slice(0, 120),
            settingZh: String(roleplayScenario.settingZh || '').slice(0, 200),
            roleZh: String(roleplayScenario.roleZh || '').slice(0, 120),
            missionZh: String(roleplayScenario.missionZh || '').slice(0, 240),
          }
        : null;

    const systemInstruction = buildChatSystemInstruction({
      language,
      enSubMode,
      ieltsPart,
      jaPoliteness,
      topic: String(topic).slice(0, 200),
      roleplayScenario: safeScenario,
    });

    const sanitizedHistory = Array.isArray(history)
      ? history.slice(-14).map((m: { role?: string; text?: string }) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: String(m.text || '').slice(0, 2000) }],
        }))
      : [];

    let promptText = '';
    if (action === 'start') {
      if (language === 'en' && enSubMode === 'ielts') {
        promptText =
          ieltsPart === 'part2'
            ? `Start a fresh IELTS Speaking Part 2 session${topic ? ` around "${topic}"` : ' on a fresh realistic topic Shirley would enjoy (travel, art, music, people, or memorable experiences)'}. Return the cueCard and your short friendly examiner intro.`
            : `Start a fresh IELTS Speaking ${ieltsPart.toUpperCase()} session${topic ? ` focused on "${topic}"` : ''}. Greet Shirley warmly in 1 short line and ask your first authentic IELTS question.`;
      } else if (language === 'en') {
        promptText = `Start a brand new fun conversation about: "${topic || 'a surprise topic related to Taylor Swift, anime art, Japan travel, or college psychology life'}". Break the ice proactively and ask Shirley an easy, engaging question!`;
      } else if (safeScenario) {
        promptText = `Start this Japanese real-life roleplay immediately in character as ${safeScenario.roleZh} at ${safeScenario.settingZh}. Greet Shirley naturally in Japanese to kick off her mission (${safeScenario.missionZh})!`;
      } else {
        promptText = `Start a brand new natural Japanese conversation (${jaPoliteness === 'casual' ? 'casual friend tone タメ口' : 'friendly polite tone です・ます'}) about: "${topic || 'a fun surprise topic related to Japan travel, latest anime, J-POP, or drawing'}". Break the ice proactively and ask Shirley an easy question!`;
      }
    } else if (action === 'part2_feedback') {
      promptText = `Shirley just finished her IELTS Part 2 monologue. Here is what she said:\n"${String(userMessage).slice(0, 3500)}"\nGive warm, natural examiner feedback in 2-3 sentences, ask one gentle Part 2/3 rounding-off follow-up question, and include 3 high-impact Band 7.0+ paraphrases/collocations in ieltsUpgrades based directly on her monologue.`;
    } else {
      const cleaned = String(userMessage || '').trim().slice(0, 3000);
      if (!cleaned) {
        return res.status(400).json({ error: 'Message cannot be empty.' });
      }
      promptText = cleaned;
    }

    const contents = [...sanitizedHistory, { role: 'user', parts: [{ text: promptText }] }];

    const response = await generateStructuredJson({
      contents,
      systemInstruction,
      responseSchema: chatResponseSchema,
    });

    const raw = (response.text || '').trim();
    const parsed = JSON.parse(raw);
    return res.json(parsed);
  } catch (error) {
    console.error('[/api/chat] Error:', error);
    const { status, error: message } = formatFriendlyGeminiError(
      error,
      '小水獺暫時忙碌中，請稍後再試一次。'
    );
    return res.status(status).json({ error: message });
  }
});

app.post('/api/ielts-summary', async (req, res) => {
  try {
    const { topic = 'IELTS Speaking', ieltsPart = 'part1', history = [] } = req.body || {};
    if (!Array.isArray(history) || history.length === 0) {
      return res.status(400).json({ error: 'Need at least one spoken exchange to generate a summary.' });
    }

    const transcript = history
      .slice(-20)
      .map((m: { role?: string; text?: string }) =>
        `${m.role === 'user' ? 'Shirley' : 'Examiner'}: ${String(m.text || '').slice(0, 1200)}`
      )
      .join('\n');

    const response = await generateStructuredJson({
      contents: `Session topic: ${String(topic).slice(0, 160)} (${String(ieltsPart).slice(0, 20)})\n\nConversation transcript:\n${transcript}\n\nPlease evaluate Shirley's IELTS Speaking performance in this session and return the structured 4-dimension mini-report.`,
      systemInstruction:
        'You are Otter Coach, an encouraging and insightful IELTS Speaking examiner evaluating Shirley (a Taiwanese sophomore college student). Give warm, honest, concrete Traditional Chinese (Taiwan) feedback grounded strictly in what Shirley actually said in the transcript. Always include all 4 dimensions: 流暢度與連貫性, 詞彙多樣性, 文法準確與句型, 美式自然表達.',
      responseSchema: ieltsSummarySchema,
    });

    const parsed = JSON.parse((response.text || '').trim());
    return res.json(parsed);
  } catch (error) {
    console.error('[/api/ielts-summary] Error:', error);
    const { status, error: message } = formatFriendlyGeminiError(
      error,
      '無法產生雅思小結報告，請稍後再試一次。'
    );
    return res.status(status).json({ error: message });
  }
});

app.post('/api/diagnose', async (req, res) => {
  try {
    const { language = 'en', jaPoliteness = 'polite', inputText = '' } = req.body || {};
    const cleaned = String(inputText || '').trim().slice(0, 2000);
    if (!cleaned) {
      return res.status(400).json({ error: 'Please enter or speak a sentence to diagnose.' });
    }

    const systemInstruction =
      language === 'ja'
        ? `You are Otter Coach, a warm Japanese N2 speaking & grammar coach for Shirley (a Taiwanese college student).
Target Japanese politeness: ${jaPoliteness === 'casual' ? 'Casual friend tone (タメ口 / 同齡朋友自然口吻)' : 'Friendly polite tone (です・ます体 / 親切禮貌體)'}.
Analyze Shirley's Japanese sentence (or mixed/imperfect Japanese attempt) and produce:
1. correctedText: Fixes particles, verb/adjective conjugations, and grammar errors while keeping her original intent. Plain Japanese text, no markdown.
2. upgradedText: How a real Japanese college student would naturally say it in ${jaPoliteness === 'casual' ? 'casual タメ口' : 'natural です・ます'}. Plain Japanese text, no markdown.
3. correctedFurigana & upgradedFurigana: Exact contiguous segments whose "t" values concatenate to the exact string, with hiragana readings in "r" for all Kanji segments.
4. explanationZh: Warm, clear Traditional Chinese (Taiwan) explanation highlighting 1 to 2 core reasons for the changes so Shirley gets it instantly.
5. keyPoints: 1 to 3 short bullet takeaways in Traditional Chinese.`
        : `You are Otter Coach, a warm American English & IELTS Speaking coach for Shirley (a Taiwanese college student majoring in counseling).
Analyze Shirley's English sentence (spoken or typed) and produce:
1. correctedText: Grammatically spotless version preserving her exact meaning (fixing tense, articles, prepositions, singular/plural, word order). Plain text, no markdown.
2. upgradedText: Natural American native speaker / IELTS Band 7.5+ phrasing that sounds smooth, expressive, and authentic. Plain text, no markdown.
3. explanationZh: Warm, easy-to-understand Traditional Chinese (Taiwan) explanation pointing out 1 to 2 key improvements without heavy grammar jargon.
4. keyPoints: 1 to 3 concise bullet takeaways in Traditional Chinese.`;

    const response = await generateStructuredJson({
      contents: `Please diagnose and refine this sentence:\n"${cleaned}"`,
      systemInstruction,
      responseSchema: diagnoseResponseSchema,
    });

    const parsed = JSON.parse((response.text || '').trim());
    return res.json(parsed);
  } catch (error) {
    console.error('[/api/diagnose] Error:', error);
    const { status, error: message } = formatFriendlyGeminiError(
      error,
      '精修分析暫時失敗，請稍後再試一次。'
    );
    return res.status(status).json({ error: message });
  }
});

app.post('/api/tts', async (req, res) => {
  try {
    const { text = '', language = 'en' } = req.body || {};
    const cleaned = String(text || '').trim().slice(0, 1500);
    if (!cleaned) {
      return res.status(400).json({ error: 'Text is required for TTS.' });
    }

    const client = getTtsClient();
    const isJa = language === 'ja';
    const voiceName = isJa ? 'Kore' : 'Zephyr';
    const style = isJa
      ? 'Warm, gentle, natural young Japanese female college student speaking clear Tokyo Japanese at a comfortable conversational pace'
      : 'Warm, friendly, clear young American female friend and IELTS coach speaking natural US English at a relaxed conversational pace';

    const response = await withRetry(() =>
      client.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleaned,
                speechMetadata: {
                  style,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      })
    );

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      return res.status(502).json({ error: 'No audio returned from TTS model.' });
    }

    return res.json({
      audioBase64: base64Audio,
      mimeType: 'audio/wav',
    });
  } catch (error) {
    console.error('[/api/tts] Error:', error);
    const message = error instanceof Error ? error.message : 'TTS generation failed.';
    return res.status(500).json({ error: message });
  }
});

app.post('/api/transcribe', async (req, res) => {
  try {
    const { audioBase64 = '', mimeType = 'audio/webm', language = 'en' } = req.body || {};
    if (!audioBase64 || typeof audioBase64 !== 'string') {
      return res.status(400).json({ error: 'Audio payload is required.' });
    }

    const safeMime = String(mimeType).split(';')[0] || 'audio/webm';
    const client = getClient();
    const langInstruction =
      language === 'ja'
        ? 'Transcribe this spoken Japanese audio accurately into natural Japanese text (with standard Kanji/Kana). Return ONLY the exact transcription text with no explanations or quotes.'
        : 'Transcribe this spoken English audio accurately into natural English text. Return ONLY the exact transcription text with no explanations or quotes.';

    const response = await withRetry(() =>
      client.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: safeMime,
                data: audioBase64,
              },
            },
            { text: langInstruction },
          ],
        },
      })
    );

    const transcript = (response.text || '').trim();
    return res.json({ transcript });
  } catch (error) {
    console.error('[/api/transcribe] Error:', error);
    const message = error instanceof Error ? error.message : 'Audio transcription failed.';
    return res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Otter Bilingual Tutor server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
