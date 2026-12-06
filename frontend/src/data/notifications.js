const STORAGE_KEY = 'nexus_notifications_v1';

const DEFAULT_PREFS = {
  desktopEnabled: true,
  soundEnabled: true,
  volume: 0.8,
};

export function loadNotificationPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    return {
      desktopEnabled: typeof parsed.desktopEnabled === 'boolean' ? parsed.desktopEnabled : DEFAULT_PREFS.desktopEnabled,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : DEFAULT_PREFS.soundEnabled,
      volume: typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? Math.max(0, Math.min(1, parsed.volume))
        : DEFAULT_PREFS.volume,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveNotificationPrefs(next) {
  const merged = {
    ...loadNotificationPrefs(),
    ...next,
  };
  merged.volume = Math.max(0, Math.min(1, Number(merged.volume) || 0));
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch { /* ignore storage errors */ }
  return merged;
}

export async function requestDesktopNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission || 'default';
  }
}

let sharedAudioCtx = null;

/**
 * Synthesizes a subtle Apple-inspired two-tone glass chime via Web Audio API.
 */
export function playCompletionChime(volume = 0.8, variant = 'complete') {
  if (typeof window === 'undefined') return;
  const clamped = Math.max(0, Math.min(1, Number(volume) || 0));
  if (clamped <= 0) return;

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  try {
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    const ctx = sharedAudioCtx;
    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(clamped * 0.22, now);
    masterGain.connect(ctx.destination);

    // Gentle ascending fifth/major third for completion; soft descending interval for error
    const notes = variant === 'error'
      ? [{ freq: 523.25, start: 0, dur: 0.22 }, { freq: 392.0, start: 0.14, dur: 0.34 }]
      : [{ freq: 659.25, start: 0, dur: 0.26 }, { freq: 880.0, start: 0.11, dur: 0.42 }];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(1, now + note.start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.dur);

      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.dur + 0.02);
    }
  } catch {
    // Ignore autoplay or audio context restrictions gracefully
  }
}

export function notifyTaskFinished({ title, body, status = 'complete' }) {
  const prefs = loadNotificationPrefs();
  if (prefs.soundEnabled && prefs.volume > 0) {
    playCompletionChime(prefs.volume, status);
  }
  if (prefs.desktopEnabled && typeof window !== 'undefined' && 'Notification' in window) {
    const inBackground = document.hidden || !document.hasFocus();
    if (inBackground && Notification.permission === 'granted') {
      try {
        const notice = new Notification(title, {
          body,
          icon: '/logo-new.png',
          silent: prefs.soundEnabled, // avoid double system sound if our chime plays
        });
        notice.onclick = () => {
          window.focus();
          notice.close();
        };
      } catch { /* ignore notification errors */ }
    }
  }
}
