import type { OtterMood } from '../types';

interface OtterMascotProps {
  mood: OtterMood;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function OtterMascot({ mood, size = 'md', className = '' }: OtterMascotProps) {
  const dims =
    size === 'sm' ? 'w-11 h-11' : size === 'lg' ? 'w-20 h-20' : 'w-14 h-14';

  const bodyAnimation =
    mood === 'thinking'
      ? 'animate-otter-nod'
      : mood === 'speaking' || mood === 'listening'
        ? 'animate-otter-float'
        : '';

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${dims} ${className}`}
      aria-hidden="true"
    >
      {/* Celebrate floating hearts */}
      {mood === 'celebrate' && (
        <>
          <svg
            viewBox="0 0 20 20"
            className="absolute -top-2 -right-1 w-4 h-4 text-[#c97a4b] animate-otter-heart pointer-events-none"
          >
            <path
              fill="currentColor"
              d="M10 17.2l-1.2-1.1C4.5 12.2 2 9.9 2 6.8 2 4.3 3.9 2.5 6.3 2.5c1.4 0 2.7.7 3.7 1.8 1-1.1 2.3-1.8 3.7-1.8C16.1 2.5 18 4.3 18 6.8c0 3.1-2.5 5.4-6.8 9.3L10 17.2z"
            />
          </svg>
          <svg
            viewBox="0 0 20 20"
            style={{ animationDelay: '0.55s' }}
            className="absolute -top-1 -left-1 w-3 h-3 text-[#d99268] animate-otter-heart pointer-events-none"
          >
            <path
              fill="currentColor"
              d="M10 17.2l-1.2-1.1C4.5 12.2 2 9.9 2 6.8 2 4.3 3.9 2.5 6.3 2.5c1.4 0 2.7.7 3.7 1.8 1-1.1 2.3-1.8 3.7-1.8C16.1 2.5 18 4.3 18 6.8c0 3.1-2.5 5.4-6.8 9.3L10 17.2z"
            />
          </svg>
        </>
      )}

      {/* Listening sound arcs */}
      {mood === 'listening' && (
        <div className="absolute -right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5 pointer-events-none">
          <span className="w-0.5 h-3 rounded-full bg-[#c97a4b] animate-otter-wave" />
          <span
            style={{ animationDelay: '0.2s' }}
            className="w-0.5 h-4 rounded-full bg-[#c97a4b] animate-otter-wave"
          />
        </div>
      )}

      {/* Hand-drawn Q-version Otter wearing headphones & hugging a cream shell */}
      <svg
        viewBox="0 0 96 96"
        className={`w-full h-full overflow-visible ${bodyAnimation}`}
        fill="none"
      >
        {/* Soft oat medallion halo */}
        <circle cx="48" cy="50" r="42" fill="#f3eadc" stroke="#e5d9c8" strokeWidth="1.5" />

        {/* Headphone band */}
        <path
          d="M21 47 C21 24, 75 24, 75 47"
          stroke="#4a7c8c"
          strokeWidth="5.5"
          strokeLinecap="round"
        />

        {/* Otter round ears */}
        <circle cx="27" cy="36" r="8" fill="#b48a6b" stroke="#3d2c24" strokeWidth="2.4" />
        <circle cx="27" cy="36" r="3.6" fill="#e6cbb2" />
        <circle cx="69" cy="36" r="8" fill="#b48a6b" stroke="#3d2c24" strokeWidth="2.4" />
        <circle cx="69" cy="36" r="3.6" fill="#e6cbb2" />

        {/* Otter plump body */}
        <ellipse cx="48" cy="74" rx="22" ry="15" fill="#b48a6b" stroke="#3d2c24" strokeWidth="2.4" />
        <ellipse cx="48" cy="75" rx="14" ry="11" fill="#f3e1cc" />

        {/* Otter head */}
        <ellipse cx="48" cy="49" rx="25" ry="21" fill="#c39a7a" stroke="#3d2c24" strokeWidth="2.4" />

        {/* Cream muzzle / cheeks */}
        <ellipse cx="48" cy="54" rx="17" ry="11.5" fill="#f9efe2" />

        {/* Soft blush */}
        <ellipse cx="32" cy="52" rx="4.2" ry="2.4" fill="#e8a48d" opacity="0.65" />
        <ellipse cx="64" cy="52" rx="4.2" ry="2.4" fill="#e8a48d" opacity="0.65" />

        {/* Eyes vary by mood */}
        {mood === 'celebrate' ? (
          <>
            <path d="M34 46 Q38 41 42 46" stroke="#3d2c24" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M54 46 Q58 41 62 46" stroke="#3d2c24" strokeWidth="2.6" strokeLinecap="round" />
          </>
        ) : mood === 'thinking' ? (
          <>
            <circle cx="38" cy="45" r="3" fill="#3d2c24" />
            <circle cx="39.2" cy="43.8" r="1" fill="#ffffff" />
            <path d="M54 45.5 Q58 43.5 61.5 45.5" stroke="#3d2c24" strokeWidth="2.4" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="38" cy="46" r="3.2" fill="#3d2c24" />
            <circle cx="39.1" cy="44.8" r="1.1" fill="#ffffff" />
            <circle cx="58" cy="46" r="3.2" fill="#3d2c24" />
            <circle cx="59.1" cy="44.8" r="1.1" fill="#ffffff" />
          </>
        )}

        {/* Cute triangular brown nose */}
        <path
          d="M44.5 51.5 Q48 49.2 51.5 51.5 Q48 55.2 44.5 51.5 Z"
          fill="#3d2c24"
        />

        {/* Whiskers */}
        <path d="M29 53 L23 52 M29.5 56 L24 57" stroke="#3d2c24" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
        <path d="M67 53 L73 52 M66.5 56 L72 57" stroke="#3d2c24" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />

        {/* Mouth varies by mood */}
        {mood === 'speaking' ? (
          <ellipse cx="48" cy="58.5" rx="3.4" ry="2.8" fill="#c97a4b" stroke="#3d2c24" strokeWidth="1.8" />
        ) : mood === 'listening' ? (
          <circle cx="48" cy="58" r="2.2" fill="#3d2c24" />
        ) : (
          <path
            d="M43.5 56.5 Q46 59.5 48 57 Q50 59.5 52.5 56.5"
            stroke="#3d2c24"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Headphone ear cups */}
        <rect x="16" y="40" width="9" height="17" rx="4.5" fill="#4a7c8c" stroke="#3d2c24" strokeWidth="2.1" />
        <rect x="71" y="40" width="9" height="17" rx="4.5" fill="#4a7c8c" stroke="#3d2c24" strokeWidth="2.1" />
        <rect x="18.5" y="44" width="2.2" height="9" rx="1.1" fill="#b7d5df" />
        <rect x="75.3" y="44" width="2.2" height="9" rx="1.1" fill="#b7d5df" />

        {/* Cream scallop shell hugged on belly */}
        <path
          d="M38 76 C38 69, 58 69, 58 76 C58 81, 53 84, 48 84 C43 84, 38 81, 38 76 Z"
          fill="#fffaf0"
          stroke="#3d2c24"
          strokeWidth="2"
        />
        <path
          d="M48 70.5 L48 83 M43.5 72 L45.5 82.5 M52.5 72 L50.5 82.5"
          stroke="#d2bfa6"
          strokeWidth="1.4"
          strokeLinecap="round"
        />

        {/* Little otter paws holding shell */}
        <ellipse cx="37" cy="76" rx="4.8" ry="3.4" transform="rotate(-18 37 76)" fill="#a77c5d" stroke="#3d2c24" strokeWidth="2" />
        <ellipse cx="59" cy="76" rx="4.8" ry="3.4" transform="rotate(18 59 76)" fill="#a77c5d" stroke="#3d2c24" strokeWidth="2" />
      </svg>
    </div>
  );
}
