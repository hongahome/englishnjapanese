import type { FuriganaSegment } from '../types';

interface FuriganaTextProps {
  text: string;
  segments?: FuriganaSegment[];
  showFurigana: boolean;
  className?: string;
}

export function FuriganaText({
  text,
  segments,
  showFurigana,
  className = '',
}: FuriganaTextProps) {
  if (!showFurigana || !segments || segments.length === 0) {
    return <span className={className}>{text}</span>;
  }

  return (
    <span className={className}>
      {segments.map((seg, idx) => {
        const hasReading = Boolean(seg.r && seg.r.trim() && seg.r.trim() !== seg.t.trim());
        if (!hasReading) {
          return <span key={idx}>{seg.t}</span>;
        }
        return (
          <ruby key={idx} className="otter-ruby">
            {seg.t}
            <rp>(</rp>
            <rt>{seg.r}</rt>
            <rp>)</rp>
          </ruby>
        );
      })}
    </span>
  );
}
