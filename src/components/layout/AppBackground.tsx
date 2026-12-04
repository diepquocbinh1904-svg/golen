/**
 * Fixed navy backdrop with soft light sources. Liquid glass needs something
 * behind it to blur — these blobs are what give the cards their depth.
 */
export function AppBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-navy-950">
      <div className="absolute -top-40 right-[-10%] h-[520px] w-[520px] rounded-full bg-accent-deep/35 blur-[120px]" />
      <div className="absolute top-[30%] -left-40 h-[460px] w-[460px] rounded-full bg-navy-600/50 blur-[120px]" />
      <div className="absolute right-[-15%] bottom-[-10%] h-[520px] w-[520px] rounded-full bg-navy-700/60 blur-[140px]" />
      {/* light streaks, echoing the motion-blur look of the references */}
      <svg className="absolute top-0 right-0 h-[420px] w-full max-w-[900px] opacity-60" viewBox="0 0 900 420" preserveAspectRatio="xMaxYMin slice">
        <defs>
          <linearGradient id="streak" x1="0" x2="1">
            <stop offset="0" stopColor="#7FB0FF" stopOpacity="0" />
            <stop offset=".6" stopColor="#7FB0FF" stopOpacity=".55" />
            <stop offset="1" stopColor="#7FB0FF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M120 300 C 380 220, 620 120, 900 60" stroke="url(#streak)" strokeWidth="1.5" fill="none" />
        <path d="M260 360 C 480 280, 700 170, 900 130" stroke="url(#streak)" strokeWidth="1" fill="none" />
        <path d="M60 250 C 330 190, 600 90, 900 10" stroke="url(#streak)" strokeWidth=".8" fill="none" />
      </svg>
      <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_0%,transparent_40%,rgb(3_7_15/0.7)_100%)]" />
    </div>
  )
}
