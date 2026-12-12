// Same generic crest as the tablet app (apps/mobile/src/ui/components.tsx). Not a real insignia.
export function Crest({ size = 54 }: { size?: number }) {
  return (
    <svg className="crest" width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <circle cx="32" cy="32" r="30" fill="var(--ink)" />
      <circle cx="32" cy="32" r="26" fill="none" stroke="var(--paper)" strokeWidth="1.5" />
      <circle cx="32" cy="32" r="22.5" fill="none" stroke="var(--paper)" strokeWidth="0.75" strokeDasharray="2 2" />
      <g fill="var(--paper)">
        <rect x="17" y="22" width="7" height="20" rx="1.2" />
        <rect x="28" y="22" width="7" height="20" rx="1.2" transform="rotate(18 31.5 42)" />
        <rect x="40" y="27" width="7" height="20" rx="1.2" transform="rotate(62 43.5 47)" />
      </g>
      <g fill="var(--ink)">
        <circle cx="20.5" cy="27" r="1.2" />
        <circle cx="20.5" cy="37" r="1.2" />
      </g>
      <rect x="12" y="46" width="40" height="2" fill="var(--signal)" />
    </svg>
  );
}
