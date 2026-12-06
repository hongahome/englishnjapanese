import { useEffect, useState } from 'react';
import { Mic, Pause, Play, RotateCcw, Send, Sparkles } from 'lucide-react';
import type { CueCard } from '../types';

interface Part2TimerCardProps {
  cueCard: CueCard;
  isListening: boolean;
  onStartVoice: () => void;
  onStopVoice: () => void;
  draftTranscript: string;
  onDraftChange: (val: string) => void;
  onSubmitMonologue: (text: string) => void;
  isSubmitting: boolean;
}

type TimerPhase = 'prep' | 'speaking' | 'done';

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function Part2TimerCard({
  cueCard,
  isListening,
  onStartVoice,
  onStopVoice,
  draftTranscript,
  onDraftChange,
  onSubmitMonologue,
  isSubmitting,
}: Part2TimerCardProps) {
  const [phase, setPhase] = useState<TimerPhase>('prep');
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [running, setRunning] = useState(true);

  useEffect(() => {
    setPhase('prep');
    setSecondsLeft(60);
    setRunning(true);
  }, [cueCard.topic, cueCard.prompt]);

  useEffect(() => {
    if (!running || phase === 'done') return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (phase === 'prep') {
            setPhase('speaking');
            return 120;
          }
          setPhase('done');
          setRunning(false);
          if (isListening) onStopVoice();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isListening, onStopVoice, phase, running]);

  const jumpToSpeaking = () => {
    setPhase('speaking');
    setSecondsLeft(120);
    setRunning(true);
    if (!isListening) onStartVoice();
  };

  const resetTimer = () => {
    if (isListening) onStopVoice();
    setPhase('prep');
    setSecondsLeft(60);
    setRunning(true);
  };

  const totalForPhase = phase === 'prep' ? 60 : 120;
  const progressPct = phase === 'done' ? 100 : ((totalForPhase - secondsLeft) / totalForPhase) * 100;

  return (
    <section className="rounded-3xl bg-[#f3eadc] border border-[#e5d9c8] p-4 sm:p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#786357] font-medium">
            <span>IELTS Part 2 題卡</span>
            <span aria-hidden="true">·</span>
            <span>
              {phase === 'prep'
                ? '階段一：1 分鐘構思準備'
                : phase === 'speaking'
                  ? '階段二：2 分鐘實戰獨白'
                  : '獨白時間結束'}
            </span>
          </div>
          <h3 className="font-display text-base sm:text-lg font-bold text-[#3d2c24] leading-snug">
            {cueCard.topic}
          </h3>
        </div>

        <div className="shrink-0 text-right">
          <div
            className={`font-mono-num text-2xl font-semibold tracking-tight ${
              secondsLeft <= 15 && phase !== 'done' ? 'text-[#c97a4b]' : 'text-[#3d2c24]'
            }`}
          >
            {formatClock(secondsLeft)}
          </div>
          <div className="text-[11px] text-[#786357]">
            {phase === 'prep' ? '準備倒數' : phase === 'speaking' ? '作答倒數' : '完成'}
          </div>
        </div>
      </div>

      {/* Slim progress track */}
      <div className="h-1.5 w-full rounded-full bg-[#e5d9c8] overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            phase === 'prep' ? 'bg-[#4a7c8c]' : phase === 'speaking' ? 'bg-[#c97a4b]' : 'bg-[#5e8b73]'
          }`}
          style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
        />
      </div>

      {/* Cue card prompt & bullets */}
      <div className="space-y-2 text-sm text-[#3d2c24] leading-relaxed">
        <p className="font-semibold">{cueCard.prompt}</p>
        <p className="text-xs text-[#786357]">You should say:</p>
        <ul className="space-y-1.5 pl-4 list-disc text-[#3d2c24]/90">
          {cueCard.bullets.map((b, i) => (
            <li key={i}>{b}</li>
          ))}
        </ul>
      </div>

      {/* Timer & speaking controls */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {phase === 'prep' ? (
          <button
            type="button"
            onClick={jumpToSpeaking}
            className="min-h-[44px] px-4 rounded-xl bg-[#4a7c8c] text-white text-sm font-medium inline-flex items-center gap-2 hover:bg-[#386270] transition-colors whitespace-nowrap"
          >
            <Mic className="w-4 h-4" />
            <span>提早開始 2 分鐘獨白</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => (isListening ? onStopVoice() : onStartVoice())}
            className={`min-h-[44px] px-4 rounded-xl text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
              isListening
                ? 'bg-[#c97a4b] text-white hover:bg-[#b5693c]'
                : 'bg-[#4a7c8c] text-white hover:bg-[#386270]'
            }`}
          >
            <Mic className="w-4 h-4" />
            <span>{isListening ? '停止收音' : '開始錄製獨白'}</span>
          </button>
        )}

        {phase !== 'done' && (
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-[#fcfaf5] border border-[#e5d9c8] text-[#3d2c24] text-sm font-medium inline-flex items-center justify-center gap-1.5 hover:bg-white transition-colors whitespace-nowrap"
          >
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{running ? '暫停' : '繼續'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={resetTimer}
          aria-label="重置計時器"
          className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-[#fcfaf5] border border-[#e5d9c8] text-[#786357] hover:text-[#3d2c24] inline-flex items-center justify-center transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Optional live monologue note/draft box so Shirley can review & submit Part 2 */}
      <div className="space-y-2 pt-1 border-t border-[#e5d9c8]">
        <textarea
          rows={3}
          value={draftTranscript}
          onChange={(e) => onDraftChange(e.target.value)}
          placeholder="構思筆記，或點擊「開始錄製獨白」讓系統記錄你的 2 分鐘回答..."
          className="w-full rounded-2xl bg-[#fcfaf5] border border-[#e5d9c8] px-3.5 py-2.5 text-sm text-[#3d2c24] placeholder:text-[#786357]/70 focus:outline-none focus:ring-2 focus:ring-[#4a7c8c]/40 resize-none"
        />
        <button
          type="button"
          disabled={!draftTranscript.trim() || isSubmitting}
          onClick={() => {
            if (isListening) onStopVoice();
            setPhase('done');
            setRunning(false);
            onSubmitMonologue(draftTranscript.trim());
          }}
          className="w-full min-h-[44px] rounded-xl bg-[#5e8b73] text-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[#48705b] disabled:opacity-45 disabled:pointer-events-none transition-colors"
        >
          {isSubmitting ? <Sparkles className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          <span>{isSubmitting ? '雅思考官批改中...' : '送出 Part 2 獨白，取得高分回饋'}</span>
        </button>
      </div>
    </section>
  );
}
