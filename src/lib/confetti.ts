const COURT_COLORS = ["#D4FF00", "#38BDF8", "#FB7185", "#F8FAFC"];

export async function fireMvpConfetti() {
  if (typeof window === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  try {
    const { default: confetti } = await import("canvas-confetti");
    confetti({
      particleCount: 55,
      spread: 68,
      origin: { y: 0.65 },
      colors: COURT_COLORS,
      disableForReducedMotion: true,
    });

    window.setTimeout(() => {
      confetti({
        particleCount: 35,
        angle: 60,
        spread: 52,
        origin: { x: 0.1, y: 0.7 },
        colors: COURT_COLORS,
        disableForReducedMotion: true,
      });
      confetti({
        particleCount: 35,
        angle: 120,
        spread: 52,
        origin: { x: 0.9, y: 0.7 },
        colors: COURT_COLORS,
        disableForReducedMotion: true,
      });
    }, 180);
  } catch {
    // Optional celebratory enhancement
  }
}
