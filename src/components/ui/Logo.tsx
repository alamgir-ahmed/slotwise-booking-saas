export function LogoMark({ className = "size-7" }: { className?: string }) {
  // A day column with three slots: one taken (hatched), one chosen (marigold), one open.
  return (
    <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
      <defs>
        <pattern id="sw-hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="1.6" height="4" fill="#ffffff" opacity="0.55" />
        </pattern>
      </defs>
      <rect width="28" height="28" rx="7" fill="#0f5c6e" />
      <rect x="6" y="5.5" width="16" height="4.5" rx="1.5" fill="#ffffff" opacity="0.28" />
      <rect x="6" y="5.5" width="16" height="4.5" rx="1.5" fill="url(#sw-hatch)" />
      <rect x="6" y="11.75" width="16" height="4.5" rx="1.5" fill="#f4b43a" />
      <rect x="6" y="18" width="16" height="4.5" rx="1.5" fill="none" stroke="#ffffff" strokeWidth="1.3" opacity="0.8" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark />
      <span className="font-display text-[1.3rem] font-bold tracking-tight text-ink">Slotwise</span>
    </span>
  );
}
