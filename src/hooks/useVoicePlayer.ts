import { useCallback, useEffect, useRef, useState } from 'react';
import { requestTtsAudio } from '../services/api';
import type { Language, VoiceEngine } from '../types';

export type PlaybackStatus = 'idle' | 'loading' | 'playing';

const EN_PREFERRED_VOICES = [
  'ava',
  'samantha',
  'jenny',
  'aria',
  'google us english',
  'allison',
  'nicky',
  'zoe',
  'siri',
];

const JA_PREFERRED_VOICES = [
  'kyoko',
  'o-ren',
  'nanami',
  'google 日本語',
  'haruka',
  'ayumi',
  'siri',
];

function pickBestBrowserVoice(voices: SpeechSynthesisVoice[], language: Language): SpeechSynthesisVoice | null {
  const langPrefix = language === 'ja' ? 'ja' : 'en-us';
  const fallbackPrefix = language === 'ja' ? 'ja' : 'en';
  const preferred = language === 'ja' ? JA_PREFERRED_VOICES : EN_PREFERRED_VOICES;

  const exactPool = voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(langPrefix));
  const pool = exactPool.length > 0 ? exactPool : voices.filter((v) => v.lang.toLowerCase().startsWith(fallbackPrefix));
  if (pool.length === 0) return null;

  for (const name of preferred) {
    const match = pool.find((v) => v.name.toLowerCase().includes(name));
    if (match) return match;
  }
  return pool[0];
}

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

export function useVoicePlayer(defaultRate: number, voiceEngine: VoiceEngine = 'fast') {
  const [status, setStatus] = useState<PlaybackStatus>('idle');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [engineUsed, setEngineUsed] = useState<'gemini' | 'browser'>(
    voiceEngine === 'fast' ? 'browser' : 'gemini'
  );

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const cacheRef = useRef<Map<string, string>>(new Map());
  const requestSeqRef = useRef(0);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const syncVoices = () => {
      voicesRef.current = window.speechSynthesis.getVoices();
    };
    syncVoices();
    window.speechSynthesis.onvoiceschanged = syncVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  const stop = useCallback(() => {
    requestSeqRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setStatus('idle');
    setActiveId(null);
  }, []);

  useEffect(() => {
    return () => {
      stop();
      cacheRef.current.forEach((url) => URL.revokeObjectURL(url));
      cacheRef.current.clear();
    };
  }, [stop]);

  const speakWithBrowser = useCallback(
    (text: string, language: Language, rate: number, seq: number, clipId: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        if (seq === requestSeqRef.current) {
          setStatus('idle');
          setActiveId(null);
        }
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = language === 'ja' ? 'ja-JP' : 'en-US';
      utterance.rate = Math.max(0.65, Math.min(1.4, rate));
      const voice = pickBestBrowserVoice(
        voicesRef.current.length > 0 ? voicesRef.current : window.speechSynthesis.getVoices(),
        language
      );
      if (voice) utterance.voice = voice;

      utterance.onstart = () => {
        if (seq !== requestSeqRef.current) return;
        setEngineUsed('browser');
        setStatus('playing');
        setActiveId(clipId);
      };
      utterance.onend = () => {
        if (seq !== requestSeqRef.current) return;
        setStatus('idle');
        setActiveId(null);
      };
      utterance.onerror = () => {
        if (seq !== requestSeqRef.current) return;
        setStatus('idle');
        setActiveId(null);
      };
      setEngineUsed('browser');
      setStatus('playing');
      setActiveId(clipId);
      window.speechSynthesis.speak(utterance);
    },
    []
  );

  const speak = useCallback(
    async (text: string, language: Language, options?: { rate?: number; clipId?: string }) => {
      const cleaned = text.trim();
      if (!cleaned) return;

      const rate = options?.rate ?? defaultRate;
      const clipId = options?.clipId ?? `${language}:${cleaned.slice(0, 48)}`;
      const cacheKey = `${language}:${cleaned}`;

      stop();
      const seq = requestSeqRef.current;
      setActiveId(clipId);

      // Fast mode: speak immediately with zero-latency native browser voice
      if (voiceEngine === 'fast' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        speakWithBrowser(cleaned, language, rate, seq, clipId);
        return;
      }

      const playBlobUrl = async (url: string) => {
        if (seq !== requestSeqRef.current) return;
        const audio = audioRef.current ?? new Audio();
        audioRef.current = audio;
        audio.src = url;
        audio.playbackRate = Math.max(0.65, Math.min(1.4, rate));
        audio.onended = () => {
          if (seq !== requestSeqRef.current) return;
          setStatus('idle');
          setActiveId(null);
        };
        audio.onerror = () => {
          if (seq !== requestSeqRef.current) return;
          speakWithBrowser(cleaned, language, rate, seq, clipId);
        };
        setEngineUsed('gemini');
        setStatus('playing');
        await audio.play();
      };

      const cachedUrl = cacheRef.current.get(cacheKey);
      if (cachedUrl) {
        try {
          await playBlobUrl(cachedUrl);
          return;
        } catch {
          speakWithBrowser(cleaned, language, rate, seq, clipId);
          return;
        }
      }

      setStatus('loading');
      try {
        const { audioBase64, mimeType } = await requestTtsAudio({ text: cleaned, language });
        if (seq !== requestSeqRef.current) return;
        const url = base64ToBlobUrl(audioBase64, mimeType);
        if (cacheRef.current.size >= 24) {
          const oldestKey = cacheRef.current.keys().next().value;
          if (oldestKey) {
            const oldUrl = cacheRef.current.get(oldestKey);
            if (oldUrl) URL.revokeObjectURL(oldUrl);
            cacheRef.current.delete(oldestKey);
          }
        }
        cacheRef.current.set(cacheKey, url);
        await playBlobUrl(url);
      } catch {
        if (seq !== requestSeqRef.current) return;
        speakWithBrowser(cleaned, language, rate, seq, clipId);
      }
    },
    [defaultRate, speakWithBrowser, stop, voiceEngine]
  );

  return {
    status,
    activeId,
    engineUsed,
    speak,
    stop,
  };
}
