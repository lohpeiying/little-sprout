import { MelodyNote } from '../types';

let globalMuted = false;
let audioCtx: AudioContext | null = null;
let activeMelodyTimeout: number | null = null;
let melodyPlaybackToken = 0;
let activeTtsAudio: HTMLAudioElement | null = null;
let activeTtsSource: AudioBufferSourceNode | null = null;
let activeTtsProgressInterval: number | null = null;
let activeTtsCancelFn: (() => void) | null = null;
let ttsPlaybackToken = 0;
const ttsAudioCache = new Map<string, string>();
let moveBeatInterval: number | null = null;

const ttsInFlightCache = new Map<string, Promise<string>>();
const TTS_PERSISTENT_CACHE_NAME = 'tts-audio-v4';

async function readPersistentTtsCache(key: string): Promise<string | undefined> {
  if (typeof window === 'undefined' || !('caches' in window)) return undefined;
  try {
    const cache = await window.caches.open(TTS_PERSISTENT_CACHE_NAME);
    const match = await cache.match(`https://tts-cache.local/${encodeURIComponent(key)}`);
    if (match) return await match.text();
  } catch {
    // Ignore storage quota or private mode issues
  }
  return undefined;
}

async function writePersistentTtsCache(key: string, base64: string): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    if (window.caches.delete) {
      void window.caches.delete('tts-audio-v1');
      void window.caches.delete('tts-audio-v2');
      void window.caches.delete('tts-audio-v3');
    }
    const cache = await window.caches.open(TTS_PERSISTENT_CACHE_NAME);
    await cache.put(
      `https://tts-cache.local/${encodeURIComponent(key)}`,
      new Response(base64, { headers: { 'Content-Type': 'text/plain' } })
    );
  } catch {
    // Ignore storage quota or private mode issues
  }
}

export function setGlobalMuted(muted: boolean) {
  globalMuted = muted;
  if (muted) {
    stopSpeech();
    stopSongMelody();
    stopTtsAudio();
    stopHyperMoveBeat();
  }
}

export function isGlobalMuted(): boolean {
  return globalMuted;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

// Warm filtered marimba / classroom piano tone (silky, zero harsh buzz)
export function playTone(
  freq: number,
  durationMs = 240,
  type: OscillatorType = 'sine',
  volume = 0.14
) {
  if (globalMuted || freq <= 0) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const durSec = Math.max(0.12, durationMs / 1000);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(2200, now);
  filter.Q.setValueAtTime(0.6, now);
  filter.connect(ctx.destination);

  const osc = ctx.createOscillator();
  const warmth = ctx.createOscillator();
  const overtone = ctx.createOscillator();
  const gain = ctx.createGain();
  const warmthGain = ctx.createGain();
  const overGain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  warmth.type = 'triangle';
  warmth.frequency.setValueAtTime(freq, now);

  overtone.type = 'sine';
  overtone.frequency.setValueAtTime(freq * 2, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(volume * 0.78, now + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.001, now + durSec);

  warmthGain.gain.setValueAtTime(0.001, now);
  warmthGain.gain.linearRampToValueAtTime(volume * 0.28, now + 0.02);
  warmthGain.gain.exponentialRampToValueAtTime(0.001, now + durSec * 0.9);

  overGain.gain.setValueAtTime(0.001, now);
  overGain.gain.linearRampToValueAtTime(volume * 0.14, now + 0.012);
  overGain.gain.exponentialRampToValueAtTime(0.001, now + durSec * 0.55);

  osc.connect(gain);
  warmth.connect(warmthGain);
  overtone.connect(overGain);
  gain.connect(filter);
  warmthGain.connect(filter);
  overGain.connect(filter);

  osc.start(now);
  warmth.start(now);
  overtone.start(now);
  osc.stop(now + durSec + 0.04);
  warmth.stop(now + durSec + 0.04);
  overtone.stop(now + durSec + 0.04);
}

// Warm filtered singing vocal formant note ("ah / oh / oo" with gentle vibrato)
const VOWEL_FORMANTS = [
  [730, 1150, 2550], // ah
  [500, 900, 2450],  // oh
  [380, 800, 2350],  // oo
  [560, 1450, 2550], // eh
];

export function playVocalFormantNote(
  freq: number,
  durationMs = 360,
  vowelIdx = 0,
  volume = 0.065
) {
  if (globalMuted || freq <= 0) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  // Keep vocal melody in warm female singing register (C4–F5)
  let singFreq = freq;
  while (singFreq < 250) singFreq *= 2;
  while (singFreq > 720) singFreq /= 2;

  const now = ctx.currentTime;
  const durSec = Math.max(0.16, durationMs / 1000);
  const [f1, f2, f3] = VOWEL_FORMANTS[Math.abs(vowelIdx) % VOWEL_FORMANTS.length];

  const source = ctx.createOscillator();
  source.type = 'sawtooth';
  source.frequency.setValueAtTime(singFreq, now);

  const subSource = ctx.createOscillator();
  subSource.type = 'triangle';
  subSource.frequency.setValueAtTime(singFreq, now);

  // Gentle natural singer vibrato (~5.2 Hz, delayed onset)
  const vibrato = ctx.createOscillator();
  const vibratoGain = ctx.createGain();
  vibrato.type = 'sine';
  vibrato.frequency.setValueAtTime(5.2, now);
  vibratoGain.gain.setValueAtTime(0, now);
  vibratoGain.gain.linearRampToValueAtTime(singFreq * 0.0045, now + Math.min(0.14, durSec * 0.4));
  vibrato.connect(vibratoGain);
  vibratoGain.connect(source.frequency);
  vibratoGain.connect(subSource.frequency);

  const masterFilter = ctx.createBiquadFilter();
  masterFilter.type = 'lowpass';
  masterFilter.frequency.setValueAtTime(2800, now);

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.001, now);
  masterGain.gain.linearRampToValueAtTime(volume, now + 0.042);
  masterGain.gain.setValueAtTime(volume * 0.9, now + Math.max(0.05, durSec * 0.72));
  masterGain.gain.exponentialRampToValueAtTime(0.001, now + durSec + 0.06);

  masterFilter.connect(masterGain);
  masterGain.connect(ctx.destination);

  // Parallel vocal tract formant resonators
  const formants = [
    { f: f1, q: 6.5, g: 1.0 },
    { f: f2, q: 8.5, g: 0.55 },
    { f: f3, q: 11.0, g: 0.22 },
  ];

  formants.forEach(({ f, q, g }) => {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(f, now);
    bp.Q.setValueAtTime(q, now);

    const fg = ctx.createGain();
    fg.gain.setValueAtTime(g, now);

    source.connect(bp);
    subSource.connect(bp);
    bp.connect(fg);
    fg.connect(masterFilter);
  });

  source.start(now);
  subSource.start(now);
  vibrato.start(now);
  source.stop(now + durSec + 0.09);
  subSource.stop(now + durSec + 0.09);
  vibrato.stop(now + durSec + 0.09);
}

// Gentle warm chord pad for melodious piano/kalimba harmony
export function playWarmChord(freq: number, durationMs = 520, volume = 0.045) {
  if (globalMuted || freq <= 0) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const durSec = Math.max(0.24, durationMs / 1000);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1100, now);
  filter.connect(ctx.destination);

  const chordRatios = [0.5, 0.75, 1.25];
  chordRatios.forEach((ratio, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = idx === 0 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq * ratio, now);

    const v = idx === 0 ? volume : volume * 0.55;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(v, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durSec);

    osc.connect(gain);
    gain.connect(filter);
    osc.start(now);
    osc.stop(now + durSec + 0.04);
  });
}

// Very soft muted rhythm pulse (used gently in Karaoke, omitted in Teacher Sing-Along)
export function playWoodblockBeat(accent = false) {
  if (globalMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(accent ? 520 : 420, now);
  osc.frequency.exponentialRampToValueAtTime(240, now + 0.04);

  gain.gain.setValueAtTime(accent ? 0.032 : 0.018, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.055);
}

// Bouncy upbeat 134 BPM synth groove for Move & Stretch
export function startHyperMoveBeat(onBeat?: (step: number) => void) {
  stopHyperMoveBeat();
  if (globalMuted) return;
  const notes = [523.25, 659.25, 783.99, 659.25, 880, 783.99, 659.25, 523.25];
  let step = 0;
  const tick = () => {
    if (globalMuted) return;
    const freq = notes[step % notes.length];
    playTone(freq, 170, 'triangle', 0.075);
    if (step % 2 === 0) {
      playWoodblockBeat(step % 4 === 0);
    }
    onBeat?.(step);
    step += 1;
  };
  tick();
  moveBeatInterval = window.setInterval(tick, 224);
}

export function stopHyperMoveBeat() {
  if (moveBeatInterval !== null) {
    window.clearInterval(moveBeatInterval);
    moveBeatInterval = null;
  }
}

export function playPopSound() {
  playTone(523.25, 95, 'sine', 0.12);
  setTimeout(() => playTone(783.99, 110, 'sine', 0.1), 45);
}

export function playSuccessChime() {
  if (globalMuted) return;
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
    setTimeout(() => playTone(freq, 190, 'sine', 0.12), idx * 90);
  });
}

export function playPurrSound() {
  if (globalMuted) return;
  playTone(196, 150, 'sine', 0.09);
  setTimeout(() => playTone(246.94, 190, 'sine', 0.09), 110);
}

export function playTambourineTap() {
  if (globalMuted) return;
  playTone(987.77, 85, 'triangle', 0.1);
  setTimeout(() => playTone(1318.51, 95, 'sine', 0.08), 35);
}

export function playYourTurnChime() {
  if (globalMuted) return;
  playTone(587.33, 140, 'sine', 0.085);
  window.setTimeout(() => playTone(783.99, 190, 'sine', 0.09), 95);
}

export function getExactLineMelody(
  melody: MelodyNote[] | undefined,
  lines: { beats?: number }[],
  lineIdx: number
): MelodyNote[] {
  if (!melody || melody.length === 0) {
    return [
      { freq: 523.25, beats: 1 },
      { freq: 587.33, beats: 1 },
      { freq: 659.25, beats: 1 },
      { freq: 523.25, beats: 1 },
    ];
  }
  const lineBeats = lines[lineIdx]?.beats || 6;
  const totalMelodyBeats = melody.reduce((s, n) => s + n.beats, 0);
  const startBeatRaw = lines.slice(0, lineIdx).reduce((s, l) => s + (l.beats || 6), 0);
  const startBeat = totalMelodyBeats > 0 ? startBeatRaw % totalMelodyBeats : 0;

  const picked: MelodyNote[] = [];
  let cursor = 0;
  // Walk twice around melody if line wraps across end of loop
  const doubled = [...melody, ...melody];
  for (const note of doubled) {
    const noteStart = cursor;
    const noteEnd = cursor + note.beats;
    const mid = (noteStart + noteEnd) / 2;
    if (mid >= startBeat && mid < startBeat + lineBeats) {
      picked.push(note);
    }
    cursor = noteEnd;
    if (cursor >= startBeat + lineBeats + 0.01) break;
  }

  if (picked.length > 0) return picked;

  const perLine = Math.max(2, Math.floor(melody.length / Math.max(1, lines.length)));
  const startIdx = (lineIdx * perLine) % melody.length;
  return Array.from({ length: Math.min(6, melody.length) }, (_, k) => melody[(startIdx + k) % melody.length]);
}

export function getMelodyDurationMs(notes: MelodyNote[], bpm: number): number {
  const msPerBeat = (60 / Math.max(60, bpm)) * 1000;
  const totalBeats = notes.reduce((s, n) => s + n.beats, 0);
  return Math.round(totalBeats * msPerBeat);
}

export function playTimedMelody(
  melody: MelodyNote[],
  bpm: number,
  options?: {
    loop?: boolean;
    withBeat?: boolean;
    withHarmony?: boolean;
    withVocalLead?: boolean;
    volume?: number;
    onNote?: (noteIndex: number, elapsedBeats: number) => void;
    onComplete?: () => void;
  }
) {
  stopSongMelody();
  if (globalMuted || melody.length === 0) {
    options?.onComplete?.();
    return;
  }

  const token = ++melodyPlaybackToken;
  const msPerBeat = (60 / Math.max(60, bpm)) * 1000;
  let idx = 0;
  let elapsedBeats = 0;
  const vol = options?.volume ?? 0.13;

  const playNext = () => {
    if (token !== melodyPlaybackToken || globalMuted) return;
    if (idx >= melody.length) {
      if (options?.loop) {
        idx = 0;
        elapsedBeats = 0;
      } else {
        options?.onComplete?.();
        return;
      }
    }

    const note = melody[idx];
    const durMs = note.beats * msPerBeat;

    if (note.freq > 0) {
      playTone(note.freq, Math.max(190, durMs * 1.05), 'sine', vol);
      if (options?.withVocalLead) {
        playVocalFormantNote(note.freq, Math.max(180, durMs * 0.96), idx, vol * 0.52);
      }
      if (options?.withHarmony && (idx === 0 || Math.round(elapsedBeats) % 2 === 0)) {
        playWarmChord(note.freq, Math.max(380, durMs * 1.7), vol * 0.34);
      }
    }
    if (options?.withBeat) {
      playWoodblockBeat(Math.round(elapsedBeats) % 2 === 0);
    }

    options?.onNote?.(idx, elapsedBeats);
    elapsedBeats += note.beats;
    idx += 1;

    activeMelodyTimeout = window.setTimeout(playNext, durMs);
  };

  playNext();
}

export function stopSongMelody() {
  melodyPlaybackToken += 1;
  if (activeMelodyTimeout !== null) {
    window.clearTimeout(activeMelodyTimeout);
    activeMelodyTimeout = null;
  }
}

let softBeatInterval: number | null = null;
let gentleMelodyTimer: number | null = null;
let gentleMelodyToken = 0;

export function startSoftBeatPulse(bpm: number, onBeat?: (step: number) => void) {
  stopSoftBeatPulse();
  if (globalMuted) return;
  const ms = Math.max(280, Math.round((60 / Math.max(60, bpm)) * 1000));
  let step = 0;
  const tick = () => {
    if (globalMuted) return;
    if (step % 2 === 0) {
      playTone(step % 4 === 0 ? 523.25 : 392.0, 140, 'sine', 0.025);
    }
    onBeat?.(step);
    step += 1;
  };
  tick();
  softBeatInterval = window.setInterval(tick, ms);
}

export function stopSoftBeatPulse() {
  if (softBeatInterval !== null) {
    window.clearInterval(softBeatInterval);
    softBeatInterval = null;
  }
}

// Gentle warm accompaniment bed (smooth chord & melody only, no noisy woodblocks)
export function startGentleMelodyBed(
  melody: MelodyNote[],
  bpm: number,
  onBeat?: (step: number) => void,
  volume = 0.055,
  withBeat = false
) {
  stopGentleMelodyBed();
  if (globalMuted || melody.length === 0) return;

  const token = ++gentleMelodyToken;
  const msPerBeat = (60 / Math.max(60, bpm)) * 1000;
  let idx = 0;

  const next = () => {
    if (token !== gentleMelodyToken || globalMuted) return;
    const note = melody[idx % melody.length];
    const durMs = Math.max(220, note.beats * msPerBeat);
    if (note.freq > 0) {
      playTone(note.freq, durMs * 1.04, 'sine', volume);
      if (idx % 2 === 0) {
        playWarmChord(note.freq, durMs * 1.6, volume * 0.42);
      }
    }
    if (withBeat) {
      playWoodblockBeat(idx % 2 === 0);
    }
    onBeat?.(idx);
    idx += 1;
    gentleMelodyTimer = window.setTimeout(next, durMs);
  };

  next();
}

export function stopGentleMelodyBed() {
  gentleMelodyToken += 1;
  if (gentleMelodyTimer !== null) {
    window.clearTimeout(gentleMelodyTimer);
    gentleMelodyTimer = null;
  }
}

export function playClapCountIn(): Promise<void> {
  if (globalMuted) return Promise.resolve();
  return new Promise((resolve) => {
    const cues = [523.25, 659.25, 783.99];
    cues.forEach((freq, i) => {
      window.setTimeout(() => {
        if (!globalMuted) {
          playTone(freq, 220, 'sine', 0.09);
        }
      }, i * 240);
    });
    window.setTimeout(resolve, cues.length * 240 + 60);
  });
}

export function stopTtsAudio() {
  ttsPlaybackToken += 1;
  stopSoftBeatPulse();
  stopGentleMelodyBed();
  stopSpeech();
  if (activeTtsProgressInterval !== null) {
    window.clearInterval(activeTtsProgressInterval);
    activeTtsProgressInterval = null;
  }
  if (activeTtsCancelFn) {
    const cancel = activeTtsCancelFn;
    activeTtsCancelFn = null;
    cancel();
  }
  if (activeTtsSource) {
    try {
      activeTtsSource.onended = null;
      activeTtsSource.stop();
      activeTtsSource.disconnect();
    } catch {
      // ignore
    }
    activeTtsSource = null;
  }
  if (activeTtsAudio) {
    activeTtsAudio.pause();
    activeTtsAudio.currentTime = 0;
    activeTtsAudio = null;
  }
}

async function resolveTtsAudioBase64(
  text: string,
  options?: {
    lang?: 'en' | 'zh';
    singing?: boolean;
    ttsMode?: 'singAlong' | 'phonicsSlow' | 'standard';
    songTitle?: string;
    style?: string;
    voiceName?: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';
    onLoadingChange?: (loading: boolean) => void;
  }
): Promise<string> {
  const cleanText = text.trim();
  const lang = options?.lang ?? (/[\u4e00-\u9fff]/.test(cleanText) && !/[a-zA-Z]{3,}/.test(cleanText) ? 'zh' : 'en');
  const voice = options?.voiceName ?? (lang === 'zh' ? 'Zephyr' : 'Kore');
  const resolvedMode = options?.ttsMode || (options?.singing ? 'singAlong' : 'standard');
  const songTitle = options?.songTitle?.trim() || '';
  const cacheKey = `v4::${lang}::${resolvedMode}::${voice}::${songTitle}::${options?.style || ''}::${cleanText}`;

  let base64 = ttsAudioCache.get(cacheKey);
  if (base64) return base64;

  base64 = await readPersistentTtsCache(cacheKey);
  if (base64) {
    ttsAudioCache.set(cacheKey, base64);
    return base64;
  }

  const existingPromise = ttsInFlightCache.get(cacheKey);
  if (existingPromise) {
    options?.onLoadingChange?.(true);
    try {
      return await existingPromise;
    } finally {
      options?.onLoadingChange?.(false);
    }
  }

  options?.onLoadingChange?.(true);
  const fetchPromise = (async () => {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: cleanText,
        lang,
        singing: Boolean(options?.singing),
        ttsMode: resolvedMode,
        songTitle: songTitle || undefined,
        style: options?.style,
        voiceName: voice,
      }),
    });
    const data = await res.json();
    if (data.fallback) {
      throw new Error('__TTS_FALLBACK__');
    }
    if (!res.ok || !data.audioBase64) {
      throw new Error(data.error || 'Could not generate warm singing voice.');
    }
    const audioStr = String(data.audioBase64);
    ttsAudioCache.set(cacheKey, audioStr);
    void writePersistentTtsCache(cacheKey, audioStr);
    return audioStr;
  })();

  ttsInFlightCache.set(cacheKey, fetchPromise);
  try {
    return await fetchPromise;
  } finally {
    ttsInFlightCache.delete(cacheKey);
    options?.onLoadingChange?.(false);
  }
}

export function prefetchTtsAudio(
  text: string,
  options?: {
    lang?: 'en' | 'zh';
    singing?: boolean;
    ttsMode?: 'singAlong' | 'phonicsSlow' | 'standard';
    songTitle?: string;
    style?: string;
    voiceName?: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';
  }
) {
  if (!text.trim() || globalMuted) return;
  void resolveTtsAudioBase64(text, options).catch(() => {
    // Silent background warmup
  });
}

let cachedVoices: SpeechSynthesisVoice[] = [];
function getAvailableVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  if (cachedVoices.length === 0) {
    cachedVoices = window.speechSynthesis.getVoices();
  }
  return cachedVoices;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  cachedVoices = window.speechSynthesis.getVoices();
  window.speechSynthesis.onvoiceschanged = () => {
    cachedVoices = window.speechSynthesis.getVoices();
  };
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = window.atob(base64);
  const len = binary.length;
  const buffer = new ArrayBuffer(len);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return buffer;
}

export function sanitizeSingTextForSpeech(text: string): string {
  return text
    .replace(/♪/g, '')
    .replace(/\n+/g, ', ')
    // Preserve letter chains like L-M-N-O or E-I-E-I-O as individual spoken letters
    .replace(/\b([A-Za-z](?:-[A-Za-z]){2,})\b/g, (match) => match.split('-').join(' '))
    // Join digraph/blend phonics markers like CL-AP, BR-IGHT, TH-OUGHTs, TO-GETH-ER into natural words
    .replace(/\b([A-Za-z]+(?:-[A-Za-z]+)+)\b/g, (match) => {
      const parts = match.split('-');
      const lowerParts = parts.map((p) => p.toLowerCase());
      // Repeated sound word like MOO-MOO -> moo moo
      if (parts.length === 2 && lowerParts[0] === lowerParts[1]) {
        return lowerParts.join(' ');
      }
      // Single-letter + lowercase like a-b or Pat-a-Cake -> spaced natural words
      if (parts.some((p) => p.length === 1 && p === p.toLowerCase())) {
        return lowerParts.join(' ');
      }
      // Hyphenated uppercase blend/digraph marker like CL-AP, BR-IGHT, RAIN-BOWs -> single natural word
      if (parts.some((p) => p.length >= 2 && p === p.toUpperCase())) {
        return lowerParts.join('');
      }
      return parts.join(' ');
    })
    // Lowercase multi-letter ALL-CAPS words like COW, MOO, QUACK so TTS reads them as words, not spelled letters
    .replace(/\b([A-Z]{2,})(s?)\b/g, (_m, word: string, suffix: string) => {
      if (word === 'ABC') return suffix ? 'A B Cs' : 'A B C';
      return word.toLowerCase() + suffix;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function splitIntoNaturalSingPhrases(text: string, lang: 'en' | 'zh'): string[] {
  const byPunct = text
    .split(/(?<=[,，!！?？;；—])\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (byPunct.length >= 2) {
    if (byPunct.length > 3) {
      return [
        byPunct.slice(0, Math.ceil(byPunct.length / 2)).join(' '),
        byPunct.slice(Math.ceil(byPunct.length / 2)).join(' '),
      ];
    }
    return byPunct;
  }
  if (lang === 'en') {
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length >= 6) {
      const mid = Math.ceil(words.length / 2);
      return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
    }
  } else {
    const chars = Array.from(text);
    if (chars.length >= 8) {
      const mid = Math.ceil(chars.length / 2);
      return [chars.slice(0, mid).join(''), chars.slice(mid).join('')];
    }
  }
  return [text];
}

function getMelodyContourPitches(
  phraseCount: number,
  melodyCue: number[] | undefined,
  lang: 'en' | 'zh'
): number[] {
  const base = lang === 'zh' ? 1.04 : 1.05;
  if (!melodyCue || melodyCue.length === 0) {
    if (phraseCount === 1) return [base + 0.04];
    if (phraseCount === 2) return [base + 0.08, base - 0.02];
    return [base + 0.03, base + 0.1, base - 0.01];
  }
  const mapFreqToVoicePitch = (freq: number) => {
    const clamped = Math.max(240, Math.min(540, freq));
    const norm = (clamped - 240) / (540 - 240); // 0..1
    return Number((0.99 + norm * 0.16).toFixed(3)); // natural lively range 0.99–1.15
  };
  const result: number[] = [];
  for (let i = 0; i < phraseCount; i++) {
    const start = Math.floor((i * melodyCue.length) / phraseCount);
    const end = Math.max(start + 1, Math.floor(((i + 1) * melodyCue.length) / phraseCount));
    const slice = melodyCue.slice(start, end).filter((f) => f > 0);
    const avg = slice.length > 0 ? slice.reduce((a, b) => a + b, 0) / slice.length : 350;
    result.push(mapFreqToVoicePitch(avg));
  }
  // Guarantee expressive rise/fall lift so multi-phrase lines never flatten out
  if (result.length >= 2 && Math.abs(result[0] - result[1]) < 0.05) {
    result[0] = Math.min(1.16, result[0] + 0.06);
    result[1] = Math.max(0.98, result[1] - 0.04);
  }
  return result;
}

function speakFallbackForTts(
  text: string,
  lang: 'en' | 'zh',
  token: number,
  options?: {
    singing?: boolean;
    melodyCue?: number[];
    playbackRate?: number;
    awaitEnded?: boolean;
    onStart?: (durationSec: number) => void;
    onProgress?: (progressRatio: number) => void;
    onEnd?: () => void;
  }
): Promise<boolean> {
  const cleanSpeakText = sanitizeSingTextForSpeech(text);
  const isSinging = Boolean(options?.singing);
  const estDurationSec = Math.max(
    1.4,
    lang === 'zh' ? cleanSpeakText.length * 0.28 : cleanSpeakText.split(/\s+/).length * 0.44
  );
  const baseRate = isSinging
    ? lang === 'zh'
      ? 0.92
      : 0.97
    : lang === 'zh'
    ? 0.88
    : 0.93;
  const rate = options?.playbackRate ? baseRate * options.playbackRate : baseRate;
  const warmPitch = isSinging ? (lang === 'zh' ? 1.06 : 1.08) : (lang === 'zh' ? 1.03 : 1.05);

  if (!options?.awaitEnded) {
    options?.onStart?.(estDurationSec);
    speakText(cleanSpeakText, lang === 'zh' ? 'zh-CN' : 'en-US', {
      rate,
      pitch: warmPitch,
      onWordCharIndex: (idx) => {
        if (token === ttsPlaybackToken && cleanSpeakText.length > 0) {
          options?.onProgress?.(Math.min(1, idx / cleanSpeakText.length));
        }
      },
      onEnd: () => {
        if (token === ttsPlaybackToken) options?.onEnd?.();
      },
    });
    return Promise.resolve(true);
  }

  return new Promise<boolean>((resolve) => {
    let settled = false;
    let progressTimer: number | null = null;
    let safetyTimer: number | null = null;
    const startedAt = Date.now();

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      if (progressTimer !== null) window.clearInterval(progressTimer);
      if (safetyTimer !== null) window.clearTimeout(safetyTimer);
      if (token === ttsPlaybackToken) {
        options?.onProgress?.(1);
        options?.onEnd?.();
      }
      resolve(ok);
    };

    options?.onStart?.(estDurationSec);
    progressTimer = window.setInterval(() => {
      if (token !== ttsPlaybackToken || globalMuted) {
        finish(false);
        return;
      }
      const elapsedSec = (Date.now() - startedAt) / 1000;
      options?.onProgress?.(Math.min(0.95, elapsedSec / estDurationSec));
    }, 100);

    safetyTimer = window.setTimeout(() => {
      finish(token === ttsPlaybackToken && !globalMuted);
    }, Math.round((estDurationSec + 3.2) * 1000));

    const phrases = isSinging
      ? splitIntoNaturalSingPhrases(cleanSpeakText, lang)
      : [cleanSpeakText];
    const phrasePitches = isSinging
      ? getMelodyContourPitches(phrases.length, options?.melodyCue, lang)
      : [warmPitch];

    const speakPhraseSeq = (idx: number) => {
      if (settled || token !== ttsPlaybackToken || globalMuted) {
        finish(false);
        return;
      }
      if (idx >= phrases.length) {
        finish(true);
        return;
      }
      const phrase = phrases[idx];
      const phrasePitch = phrasePitches[idx] ?? warmPitch;
      speakText(phrase, lang === 'zh' ? 'zh-CN' : 'en-US', {
        rate,
        pitch: phrasePitch,
        onWordCharIndex: (charIdx) => {
          if (token === ttsPlaybackToken && cleanSpeakText.length > 0) {
            const baseOffset = phrases.slice(0, idx).join(' ').length;
            options?.onProgress?.(Math.min(1, (baseOffset + charIdx) / cleanSpeakText.length));
          }
        },
        onEnd: () => {
          if (idx + 1 < phrases.length && token === ttsPlaybackToken) {
            window.setTimeout(() => speakPhraseSeq(idx + 1), 35);
          } else {
            finish(token === ttsPlaybackToken && !globalMuted);
          }
        },
      });
    };

    speakPhraseSeq(0);
  });
}

export async function playTtsAudio(
  text: string,
  options?: {
    lang?: 'en' | 'zh';
    singing?: boolean;
    melodyCue?: number[];
    ttsMode?: 'singAlong' | 'phonicsSlow' | 'standard';
    songTitle?: string;
    style?: string;
    voiceName?: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';
    playbackRate?: number;
    awaitEnded?: boolean;
    onLoadingChange?: (loading: boolean) => void;
    onStart?: (durationSec: number) => void;
    onProgress?: (progressRatio: number) => void;
    onEnd?: () => void;
    onError?: (msg: string) => void;
  }
): Promise<boolean> {
  ttsPlaybackToken += 1;
  if (activeTtsProgressInterval !== null) {
    window.clearInterval(activeTtsProgressInterval);
    activeTtsProgressInterval = null;
  }
  if (activeTtsCancelFn) {
    const cancel = activeTtsCancelFn;
    activeTtsCancelFn = null;
    cancel();
  }
  if (activeTtsSource) {
    try {
      activeTtsSource.onended = null;
      activeTtsSource.stop();
      activeTtsSource.disconnect();
    } catch {
      // ignore
    }
    activeTtsSource = null;
  }
  if (activeTtsAudio) {
    activeTtsAudio.pause();
    activeTtsAudio.currentTime = 0;
    activeTtsAudio = null;
  }
  stopSpeech();

  if (globalMuted) {
    options?.onEnd?.();
    return false;
  }

  // Unlock AudioContext synchronously during the tap gesture so mobile Safari/Chrome allow playback after fetch
  const ctx = getAudioContext();
  const token = ttsPlaybackToken;
  const resolvedLang: 'en' | 'zh' =
    options?.lang ??
    (/[\u4e00-\u9fff]/.test(text) && !/[a-zA-Z]{3,}/.test(text) ? 'zh' : 'en');

  try {
    const base64 = await resolveTtsAudioBase64(text, options);

    if (token !== ttsPlaybackToken || globalMuted) {
      return false;
    }

    // Prefer Web Audio Buffer playback (works reliably on iOS/Android after async fetch)
    if (ctx) {
      try {
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        const audioBuffer = base64ToArrayBuffer(base64);
        const decoded = await ctx.decodeAudioData(audioBuffer);

        if (token !== ttsPlaybackToken || globalMuted) {
          return false;
        }

        const rate = options?.playbackRate || 1;
        const durationSec = (decoded.duration || 3) / rate;
        const source = ctx.createBufferSource();
        source.buffer = decoded;
        source.playbackRate.value = rate;
        source.connect(ctx.destination);
        activeTtsSource = source;
        options?.onStart?.(durationSec);

        const startedAt = ctx.currentTime;
        activeTtsProgressInterval = window.setInterval(() => {
          if (token !== ttsPlaybackToken || globalMuted) {
            if (activeTtsProgressInterval !== null) {
              window.clearInterval(activeTtsProgressInterval);
              activeTtsProgressInterval = null;
            }
            return;
          }
          const elapsed = Math.max(0, ctx.currentTime - startedAt);
          if (durationSec > 0) {
            options?.onProgress?.(Math.min(1, elapsed / durationSec));
          }
        }, 80);

        if (options?.awaitEnded) {
          return await new Promise<boolean>((resolve) => {
            let settled = false;
            const finish = (ok: boolean) => {
              if (settled) return;
              settled = true;
              activeTtsCancelFn = null;
              if (activeTtsProgressInterval !== null) {
                window.clearInterval(activeTtsProgressInterval);
                activeTtsProgressInterval = null;
              }
              if (activeTtsSource === source) activeTtsSource = null;
              resolve(ok);
            };
            activeTtsCancelFn = () => finish(false);
            source.onended = () => {
              if (token === ttsPlaybackToken) {
                options?.onProgress?.(1);
                options?.onEnd?.();
                finish(true);
              } else {
                finish(false);
              }
            };
            source.start(0);
          });
        }

        source.onended = () => {
          if (activeTtsProgressInterval !== null) {
            window.clearInterval(activeTtsProgressInterval);
            activeTtsProgressInterval = null;
          }
          if (activeTtsSource === source) activeTtsSource = null;
          if (token === ttsPlaybackToken) {
            options?.onProgress?.(1);
            options?.onEnd?.();
          }
        };
        source.start(0);
        return true;
      } catch {
        // Fall through to HTMLAudioElement if decodeAudioData fails
      }
    }

    const audio = new Audio(`data:audio/wav;base64,${base64}`);
    if (options?.playbackRate) {
      audio.playbackRate = options.playbackRate;
    }
    activeTtsAudio = audio;

    if (options?.awaitEnded) {
      return await new Promise<boolean>((resolve) => {
        let settled = false;
        const finish = (ok: boolean) => {
          if (settled) return;
          settled = true;
          resolve(ok);
        };
        audio.onloadedmetadata = () => {
          if (token === ttsPlaybackToken) {
            options?.onStart?.(audio.duration || 3);
          }
        };
        audio.ontimeupdate = () => {
          if (token === ttsPlaybackToken && audio.duration > 0) {
            options?.onProgress?.(audio.currentTime / audio.duration);
          } else if (token !== ttsPlaybackToken) {
            audio.pause();
            finish(false);
          }
        };
        audio.onended = () => {
          if (token === ttsPlaybackToken) {
            activeTtsAudio = null;
            options?.onEnd?.();
            finish(true);
          } else {
            finish(false);
          }
        };
        audio.onpause = () => {
          if (token !== ttsPlaybackToken) {
            finish(false);
          }
        };
        audio.onerror = () => {
          if (token === ttsPlaybackToken) {
            activeTtsAudio = null;
            options?.onError?.('Audio playback failed.');
            options?.onEnd?.();
          }
          finish(false);
        };
        audio.play().catch(async () => {
          if (token === ttsPlaybackToken) {
            activeTtsAudio = null;
            const ok = await speakFallbackForTts(text, resolvedLang, token, options);
            finish(ok);
          } else {
            finish(false);
          }
        });
      });
    }

    audio.onloadedmetadata = () => {
      if (token === ttsPlaybackToken) {
        options?.onStart?.(audio.duration || 6);
      }
    };
    audio.ontimeupdate = () => {
      if (token === ttsPlaybackToken && audio.duration > 0) {
        options?.onProgress?.(audio.currentTime / audio.duration);
      }
    };
    audio.onended = () => {
      if (token === ttsPlaybackToken) {
        activeTtsAudio = null;
        options?.onEnd?.();
      }
    };
    audio.onerror = () => {
      if (token === ttsPlaybackToken) {
        activeTtsAudio = null;
        options?.onError?.('Audio playback failed.');
        options?.onEnd?.();
      }
    };

    await audio.play();
    return true;
  } catch (err) {
    options?.onLoadingChange?.(false);
    const msg = err instanceof Error ? err.message : 'Unable to generate Gemini voice audio.';
    if (msg !== '__TTS_FALLBACK__') {
      options?.onError?.(`${msg} Using built-in teacher voice instead.`);
    }
    if (token === ttsPlaybackToken && !globalMuted) {
      return await speakFallbackForTts(text, resolvedLang, token, options);
    }
    options?.onEnd?.();
    return false;
  }
}

export function stopSpeech() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

let activeSpeechUtterance: SpeechSynthesisUtterance | null = null;

export function speakText(
  text: string,
  lang: 'en-US' | 'zh-CN' = 'en-US',
  options?: {
    rate?: number;
    pitch?: number;
    onWordCharIndex?: (charIndex: number) => void;
    onEnd?: () => void;
  }
) {
  if (globalMuted) {
    options?.onEnd?.();
    return;
  }
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options?.onEnd?.();
    return;
  }

  try {
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }

  const utterance = new SpeechSynthesisUtterance(text);
  activeSpeechUtterance = utterance;
  utterance.lang = lang;
  utterance.rate = options?.rate ?? (lang === 'zh-CN' ? 0.85 : 0.88);
  utterance.pitch = options?.pitch ?? 1.08;

  const voices = getAvailableVoices();
  const langVoices = voices.filter((v) => {
    const vLang = v.lang.toLowerCase();
    const vName = v.name.toLowerCase();
    if (lang === 'zh-CN') {
      return (
        vLang === 'zh-cn' ||
        vLang === 'zh-sg' ||
        vLang.startsWith('zh') ||
        vName.includes('chinese') ||
        vName.includes('mandarin') ||
        vName.includes('putonghua')
      );
    }
    return vLang === 'en-us' || vLang === 'en-sg' || vLang === 'en-gb' || vLang.startsWith('en');
  });

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const name = v.name.toLowerCase();
    const vLang = v.lang.toLowerCase();
    let score = 0;
    if (name.includes('natural') || name.includes('neural') || name.includes('online')) score += 60;
    if (name.includes('enhanced') || name.includes('premium') || name.includes('siri')) score += 45;
    if (lang === 'zh-CN') {
      if (name.includes('xiaoxiao') || name.includes('xiaoyi')) score += 55;
      if (name.includes('google 普通话') || name.includes('google chinese')) score += 45;
      if (name.includes('ting-ting') || name.includes('tingting')) score += 40;
      if (name.includes('sin-ji') || name.includes('mei-jia')) score += 28;
      if (name.includes('huihui') || name.includes('yaoyao')) score += 12;
      if (vLang === 'zh-cn') score += 8;
    } else {
      if (name.includes('aria') || name.includes('jenny') || name.includes('ava') || name.includes('emma')) score += 55;
      if (name.includes('google us english') || name.includes('google uk english female')) score += 48;
      if (name.includes('samantha') || name.includes('karen') || name.includes('victoria')) score += 40;
      if (name.includes('female') || name.includes('woman')) score += 15;
      if (name.includes('zira')) score += 8;
      if (name.includes('david') || name.includes('mark') || name.includes('espeak')) score -= 30;
      if (vLang === 'en-us') score += 8;
    }
    return score;
  };

  const match = [...langVoices].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0];
  if (match) {
    utterance.voice = match;
  }

  if (options?.onWordCharIndex) {
    utterance.onboundary = (event) => {
      if (typeof event.charIndex === 'number') {
        options.onWordCharIndex?.(event.charIndex);
      }
    };
  }
  utterance.onend = () => {
    activeSpeechUtterance = null;
    options?.onEnd?.();
  };
  utterance.onerror = () => {
    activeSpeechUtterance = null;
    options?.onEnd?.();
  };

  try {
    window.speechSynthesis.speak(utterance);
  } catch {
    options?.onEnd?.();
  }
}

export function speakTeacherAsync(
  text: string,
  lang: 'en-US' | 'zh-CN' = 'en-US',
  options?: { rate?: number; pitch?: number }
): Promise<void> {
  if (globalMuted) return Promise.resolve();
  return new Promise((resolve) => {
    const estMs = Math.max(1100, Math.min(4800, text.length * 130));
    const timer = window.setTimeout(resolve, estMs);
    speakText(text, lang, {
      rate: options?.rate ?? (lang === 'zh-CN' ? 0.90 : 0.94),
      pitch: options?.pitch ?? 1.04,
      onEnd: () => {
        window.clearTimeout(timer);
        resolve();
      },
    });
  });
}
