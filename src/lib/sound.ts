const SOUND_MUTE_KEY = "papafadhel_sound_muted";

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (audioCtx && audioCtx.state === "closed") {
    audioCtx = null;
  }
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return null;
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function getSoundMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SOUND_MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SOUND_MUTE_KEY, muted ? "1" : "0");
  } catch {
    // ignore storage errors
  }
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = "sine",
  volume = 0.09,
  delaySec = 0
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, start + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  } catch {
    // Ignore transient Web Audio state errors on mobile browsers
  }
}

export function playScoreSound(team: "A" | "B", delta: 1 | -1) {
  if (getSoundMuted()) return;
  if (delta === -1) {
    playTone(280, 0.08, "triangle", 0.07);
    return;
  }
  const base = team === "A" ? 587.33 : 523.25; // D5 vs C5
  playTone(base, 0.075, "sine", 0.09);
}

export function playServeSwitchSound() {
  if (getSoundMuted()) return;
  playTone(659.25, 0.09, "sine", 0.08, 0);
  playTone(880, 0.13, "sine", 0.09, 0.09);
}

export function playVictoryChime() {
  if (getSoundMuted()) return;
  playTone(523.25, 0.12, "triangle", 0.09, 0);
  playTone(659.25, 0.12, "triangle", 0.09, 0.1);
  playTone(783.99, 0.14, "triangle", 0.1, 0.2);
  playTone(1046.5, 0.26, "sine", 0.11, 0.32);
}
