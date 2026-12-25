'use client';

export default function LoginSwitchBorderOverlay({
  active,
  loop = false,
  radius = 23,
}: {
  active: boolean;
  loop?: boolean;
  radius?: number;
}) {
  if (!active) return null;

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 h-full w-full"
    >
      <rect
        x="1.5"
        y="1.5"
        width="calc(100% - 3px)"
        height="calc(100% - 3px)"
        rx={radius}
        ry={radius}
        fill="none"
        stroke="#2563eb"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="10 10"
        className={loop ? 'animate-dotted-border-loop' : 'animate-dotted-border'}
      />
    </svg>
  );
}
