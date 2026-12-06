import { useCallback, useEffect, useRef, useState } from 'react';
import { requestAudioTranscription } from '../services/api';
import type { InputMode, Language } from '../types';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: {
        transcript: string;
      };
    };
  };
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  const ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  return typeof ctor === 'function' ? (ctor as new () => SpeechRecognitionInstance) : null;
}

function pickSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('讀取錄音檔失敗'));
    reader.readAsDataURL(blob);
  });
}

export function useSpeechInput(options: {
  language: Language;
  inputMode: InputMode;
  autoStopOnSilence?: boolean;
  silenceMs?: number;
  onTranscriptReady: (text: string) => void;
  onBeforeStart?: () => void;
}) {
  const {
    language,
    inputMode,
    autoStopOnSilence = true,
    silenceMs = 1300,
    onTranscriptReady,
    onBeforeStart,
  } = options;

  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  const liveSupported = Boolean(getSpeechRecognitionCtor());
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const finalBufferRef = useRef('');
  const latestInterimRef = useRef('');
  const deliveredRef = useRef(false);
  const silenceTimerRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const onTranscriptRef = useRef(onTranscriptReady);
  onTranscriptRef.current = onTranscriptReady;
  const autoStopRef = useRef(autoStopOnSilence);
  autoStopRef.current = autoStopOnSilence;
  const silenceMsRef = useRef(silenceMs);
  silenceMsRef.current = silenceMs;

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setRecordingSeconds(0);
  }, []);

  const stopStream = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const flushLiveRecognition = useCallback(() => {
    clearSilenceTimer();
    clearTimer();
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onresult = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // ignore stop errors
      }
    }
    setIsListening(false);
    const merged = [finalBufferRef.current, latestInterimRef.current].filter(Boolean).join(' ').trim();
    finalBufferRef.current = '';
    latestInterimRef.current = '';
    setInterimText('');
    if (merged && !deliveredRef.current) {
      deliveredRef.current = true;
      onTranscriptRef.current(merged);
    }
  }, [clearSilenceTimer, clearTimer]);

  const cancel = useCallback(() => {
    clearSilenceTimer();
    clearTimer();
    deliveredRef.current = true;
    finalBufferRef.current = '';
    latestInterimRef.current = '';
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // ignore abort errors
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
      mediaRecorderRef.current = null;
    }
    stopStream();
    setIsListening(false);
    setIsTranscribing(false);
    setInterimText('');
  }, [clearSilenceTimer, clearTimer, stopStream]);

  useEffect(() => {
    return () => {
      cancel();
    };
  }, [cancel]);

  const stop = useCallback(() => {
    clearSilenceTimer();
    clearTimer();
    if (recognitionRef.current) {
      const hasBufferedText = Boolean(
        (finalBufferRef.current || latestInterimRef.current).trim()
      );
      if (hasBufferedText) {
        // Zero-latency flush: deliver already-recognized text right away instead of waiting for browser onend
        flushLiveRecognition();
        return;
      }
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      return;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  }, [clearSilenceTimer, clearTimer, flushLiveRecognition]);

  const startRecordMode = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('目前瀏覽器不支援錄音功能，請改用下方文字輸入框。');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = pickSupportedRecorderMime();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        clearTimer();
        stopStream();
        setIsListening(false);
        const actualMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: actualMime });
        chunksRef.current = [];
        mediaRecorderRef.current = null;

        if (blob.size < 400) {
          setError('沒有收到聲音喔，請靠近麥克風再試一次。');
          return;
        }

        setIsTranscribing(true);
        try {
          const audioBase64 = await blobToBase64(blob);
          const { transcript } = await requestAudioTranscription({
            audioBase64,
            mimeType: actualMime,
            language,
          });
          const cleaned = transcript.trim();
          if (cleaned) {
            onTranscriptRef.current(cleaned);
          } else {
            setError('沒有辨識到清楚的語句，可以再試一次或改用文字輸入。');
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : 'AI 轉寫失敗，請再試一次。');
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start(250);
      setIsListening(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      stopStream();
      setIsListening(false);
      setError('需要允許麥克風權限才能開口練習喔（請檢查 Safari 網站設定）。');
    }
  }, [clearTimer, language, stopStream]);

  const startLiveMode = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      void startRecordMode();
      return;
    }

    clearSilenceTimer();
    const recognition = new Ctor();
    recognition.lang = language === 'ja' ? 'ja-JP' : 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;
    finalBufferRef.current = '';
    latestInterimRef.current = '';
    deliveredRef.current = false;
    setInterimText('');

    recognition.onresult = (event) => {
      let interim = '';
      let sawFinalInEvent = false;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const chunk = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) {
          sawFinalInEvent = true;
          finalBufferRef.current += (finalBufferRef.current ? ' ' : '') + chunk.trim();
        } else {
          interim += chunk;
        }
      }
      latestInterimRef.current = interim.trim();
      const combined = [finalBufferRef.current, latestInterimRef.current].filter(Boolean).join(' ');
      setInterimText(combined);

      if (autoStopRef.current && combined.trim().length > 0) {
        clearSilenceTimer();
        const delay = sawFinalInEvent && !latestInterimRef.current
          ? Math.min(silenceMsRef.current, 1050)
          : silenceMsRef.current;
        silenceTimerRef.current = window.setTimeout(() => {
          flushLiveRecognition();
        }, delay);
      }
    };

    recognition.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        clearSilenceTimer();
        setError('麥克風權限被阻擋了，請在瀏覽器設定中允許麥克風，或切換至文字輸入。');
      } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
        clearSilenceTimer();
        setError('即時語音辨識暫時中斷，建議切換「AI 錄音轉寫」模式更穩定喔！');
      }
    };

    recognition.onend = () => {
      clearSilenceTimer();
      clearTimer();
      setIsListening(false);
      recognitionRef.current = null;
      const merged = [finalBufferRef.current, latestInterimRef.current].filter(Boolean).join(' ').trim();
      finalBufferRef.current = '';
      latestInterimRef.current = '';
      setInterimText('');
      if (merged && !deliveredRef.current) {
        deliveredRef.current = true;
        onTranscriptRef.current(merged);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setIsListening(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      recognitionRef.current = null;
      void startRecordMode();
    }
  }, [clearSilenceTimer, clearTimer, flushLiveRecognition, language, startRecordMode]);

  const toggle = useCallback(() => {
    setError(null);
    if (isTranscribing) return;
    if (isListening) {
      stop();
      return;
    }
    onBeforeStart?.();
    if (inputMode === 'record' || !liveSupported) {
      void startRecordMode();
    } else {
      startLiveMode();
    }
  }, [inputMode, isListening, isTranscribing, liveSupported, onBeforeStart, startLiveMode, startRecordMode, stop]);

  const clearError = useCallback(() => setError(null), []);

  return {
    isListening,
    isTranscribing,
    interimText,
    recordingSeconds,
    error,
    liveSupported,
    toggle,
    stop,
    cancel,
    clearError,
  };
}
