import { Bookmark, BookmarkCheck, Volume2, X } from 'lucide-react';
import { OtterMascot } from './OtterMascot';
import type { IeltsSummaryReport, Language } from '../types';

interface IeltsReportCardProps {
  report: IeltsSummaryReport;
  onClose: () => void;
  onSpeak: (text: string, lang: Language, options?: { rate?: number; clipId?: string }) => void;
  speechRate: number;
  isPhraseSaved: (phrase: string) => boolean;
  onToggleSavePhrase: (payload: {
    language: Language;
    phrase: string;
    noteZh: string;
    source: 'ielts';
  }) => void;
}

export function IeltsReportCard({
  report,
  onClose,
  onSpeak,
  speechRate,
  isPhraseSaved,
  onToggleSavePhrase,
}: IeltsReportCardProps) {
  return (
    <section
      aria-label="雅思口說四維度小結報告"
      className="rounded-3xl bg-white border border-[#dfd1be] p-5 sm:p-6 shadow-[0_8px_28px_rgba(61,44,36,0.06)] space-y-5"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <OtterMascot mood="celebrate" size="md" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-[#786357] font-medium">
              <span>雅思口說小結報告</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num font-bold text-[#4a7c8c]">{report.estimatedBand}</span>
            </div>
            <h3 className="font-display text-lg font-bold text-[#3d2c24] mt-0.5 leading-snug">
              這次表現很棒，一起看四維度亮點
            </h3>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="收起小結報告"
          className="min-w-[40px] min-h-[40px] rounded-xl text-[#786357] hover:text-[#3d2c24] hover:bg-[#f3eadc] inline-flex items-center justify-center shrink-0 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Overall Praise */}
      <p className="text-[15px] leading-relaxed text-[#3d2c24] bg-[#fcfaf5] border border-[#efe5d7] rounded-2xl p-4">
        {report.overallPraiseZh}
      </p>

      {/* 4 Dimensions Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {report.dimensions.map((dim, idx) => (
          <div
            key={idx}
            className="rounded-2xl bg-[#f8f2e7] border border-[#eae0d0] p-3.5 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#3d2c24]">{dim.nameZh}</span>
              <span className="font-mono-num font-semibold text-[#4a7c8c]">{dim.scoreLabel}</span>
            </div>
            <p className="text-xs sm:text-[13px] text-[#786357] leading-relaxed">{dim.feedbackZh}</p>
          </div>
        ))}
      </div>

      {/* Next Practice Focus */}
      <div className="rounded-2xl bg-[#f3eadc] border border-[#e5d9c8] p-4 space-y-1">
        <div className="text-xs font-bold text-[#c97a4b]">下次練習優先聚焦</div>
        <p className="text-sm text-[#3d2c24] leading-relaxed">{report.nextFocusZh}</p>
      </div>

      {/* Power Phrases with Bookmark & Listen */}
      {report.powerPhrases && report.powerPhrases.length > 0 && (
        <div className="space-y-2.5 pt-1">
          <div className="text-xs font-bold text-[#4a7c8c]">推薦收進口袋本的高分句</div>
          <div className="space-y-2">
            {report.powerPhrases.map((item, idx) => {
              const saved = isPhraseSaved(item.phrase);
              return (
                <div
                  key={idx}
                  className="rounded-2xl bg-[#fcfaf5] border border-[#eee3d4] p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-sm font-semibold text-[#3d2c24] leading-snug">
                      {item.phrase}
                    </div>
                    <div className="text-xs text-[#786357] leading-relaxed">{item.meaningZh}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onSpeak(item.phrase, 'en', {
                          rate: speechRate,
                          clipId: `report-phrase-${idx}`,
                        })
                      }
                      aria-label="聽發音"
                      className="min-w-[38px] min-h-[38px] rounded-xl bg-[#f3eadc] text-[#3d2c24] hover:bg-[#e8dbc8] inline-flex items-center justify-center transition-colors"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onToggleSavePhrase({
                          language: 'en',
                          phrase: item.phrase,
                          noteZh: item.meaningZh,
                          source: 'ielts',
                        })
                      }
                      aria-label={saved ? '已收藏到口袋好句本' : '收藏到口袋好句本'}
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
    </section>
  );
}
