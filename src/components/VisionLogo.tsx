export function VisionLogo({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="vision-logo-grad" x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60a5fa" />
          <stop offset="100%" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="12" stroke="url(#vision-logo-grad)" strokeWidth="1.5" strokeOpacity="0.85" />
      <ellipse cx="16" cy="16" rx="12" ry="5" transform="rotate(-28 16 16)" stroke="#38bdf8" strokeWidth="1.2" strokeOpacity="0.7" />
      <ellipse cx="16" cy="16" rx="12" ry="5" transform="rotate(28 16 16)" stroke="#8b5cf6" strokeWidth="1.2" strokeOpacity="0.65" />
      <circle cx="16" cy="16" r="3.4" fill="url(#vision-logo-grad)" />
    </svg>
  );
}
