import { useId } from "react";

/**
 * Upskill mark: a "U" ribbon that rises into an up-arrow (growth), cyan → blue → violet,
 * with a soft glow on a dark tile. Same artwork as src/app/icon.svg (the favicon).
 */
export function Logo({ className = "size-8", title = "Upskill" }: { className?: string; title?: string }) {
  const id = useId().replace(/:/g, "");
  const grad = `logo-grad-${id}`;
  const glow = `logo-glow-${id}`;
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label={title}>
      <defs>
        <linearGradient id={grad} x1="12" y1="34" x2="58" y2="16" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#1ec8ff" />
          <stop offset="0.5" stopColor="#2b54ff" />
          <stop offset="1" stopColor="#9b30ff" />
        </linearGradient>
        <filter id={glow} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="3.6" />
        </filter>
      </defs>
      <rect width="64" height="64" rx="14" fill="#07071a" />
      <g fill={`url(#${grad})`}>
        {/* glow layer */}
        <g filter={`url(#${glow})`} opacity="0.85">
          <Mark />
        </g>
        <Mark />
      </g>
    </svg>
  );
}

/** U-ribbon + arrow head, drawn as filled shapes so the gradient flows across both. */
function Mark() {
  return (
    <>
      {/* ribbon: down the left, round the bottom, up the right into the arrow shaft */}
      <path d="M13 19c0-1.1.9-2 2-2h2c4.5 0 8 3.6 8 8.2V37a8 8 0 0 0 16 0V25h12v12a20 20 0 0 1-40 0Z" />
      {/* arrow head */}
      <path d="M34 26.6 45.6 11.3c.8-1 2-1 2.8 0L60 26.6c.5.7 0 1.6-.8 1.6H34.8c-.8 0-1.3-.9-.8-1.6Z" />
    </>
  );
}
