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

// Warm marimba/glockenspiel tone (no harsh buzz)
export function playTone(
  freq: number,
  durationMs = 220,
  type: OscillatorType = 'sine',
  volume = 0.14
) {
  if (globalMuted || freq <= 0) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const overtone = ctx.createOscillator();
  const gain = ctx.createGain();
  const overGain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  overtone.type = 'sine';
  overtone.frequency.setValueAtTime(freq * 2, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, now + durationMs / 1000);

  overGain.gain.setValueAtTime(0.001, now);
  overGain.gain.linearRampToValueAtTime(volume * 0.22, now + 0.01);
  overGain.gain.exponentialRampToValueAtTime(0.001, now + (durationMs * 0.65) / 1000);

  osc.connect(gain);
  overtone.connect(overGain);
  gain.connect(ctx.destination);
  overGain.connect(ctx.destination);

  osc.start(now);
  overtone.start(now);
  osc.stop(now + durationMs / 1000 + 0.03);
  overtone.stop(now + durationMs / 1000 + 0.03);
}

// Soft woodblock beat for musical accompaniment
export function playWoodblockBeat(accent = false) {
  if (globalMuted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(accent ? 780 : 580, now);
  osc.frequency.exponentialRampToValueAtTime(320, now + 0.045);

  gain.gain.setValueAtTime(accent ? 0.07 : 0.04, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.06);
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

export function playTimedMelody(
  melody: MelodyNote[],
  bpm: number,
  options?: {
    loop?: boolean;
    withBeat?: boolean;
    withHarmony?: boolean;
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
  const msPerBeat = (60 / bpm) * 1000;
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
      playTone(note.freq, Math.max(170, durMs * 0.92), 'sine', vol);
      if (options?.withHarmony && idx % 2 === 0) {
        // Warm octave-lower fifth/root harmony pad
        playTone(note.freq * 0.5, Math.max(280, durMs * 1.4), 'triangle', vol * 0.38);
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
      playTone(step % 4 === 0 ? 523.25 : 392.0, 120, 'triangle', 0.032);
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

// Soft, warm musical bed for Sing-Along mode so the teacher's voice stays front-and-center
export function startGentleMelodyBed(
  melody: MelodyNote[],
  bpm: number,
  onBeat?: (step: number) => void,
  volume = 0.022
) {
  stopGentleMelodyBed();
  if (globalMuted || melody.length === 0) return;

  const token = ++gentleMelodyToken;
  const msPerBeat = (60 / Math.max(60, bpm)) * 1000;
  let idx = 0;

  const next = () => {
    if (token !== gentleMelodyToken || globalMuted) return;
    const note = melody[idx % melody.length];
    const durMs = Math.max(200, note.beats * msPerBeat);
    if (note.freq > 0) {
      playTone(note.freq, durMs * 0.9, 'sine', volume);
      if (idx % 2 === 0) {
        playTone(note.freq * 0.5, durMs * 1.3, 'triangle', volume * 0.45);
      }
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

// Turns syllable-chunked lyrics (e.g. "CL-AP", "TH-OUGHT", "twin-kle") into whole words so
// the voice says "clap" and not "C L A P". Letter chains like "E-I-E-I-O" or "L-M-N-O" stay as letters,
// and repeated chunks like "MOO-MOO" become "moo moo".
export function cleanLyricsForSpeech(text: string): string {
  return text.replace(/[A-Za-z]+(?:-[A-Za-z]+)+/g, (chain) => {
    const parts = chain.split('-');
    // Letter chains such as E-I-E-I-O or L-M-N-O are spoken letter by letter
    if (parts.every((p) => p.length <= 1)) {
      return parts.join(' ');
    }
    // Syllable chunks written in capitals (CL-AP, TH-OUGHTs, TO-GETH-ER) become whole words
    if (parts.every((p) => /^[A-Z]+s?$/.test(p))) {
      const lower = parts.map((p) => p.toLowerCase());
      return lower.every((p) => p === lower[0]) ? lower.join(' ') : lower.join('');
    }
    // Anything else (Pat-a-Cake, A-a-Apple, Sing-Along) is separate words
    return parts.join(' ');
  });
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
  text = cleanLyricsForSpeech(text);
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

function speakFallbackForTts(
  text: string,
  lang: 'en' | 'zh',
  token: number,
  options?: {
    playbackRate?: number;
    awaitEnded?: boolean;
    onStart?: (durationSec: number) => void;
    onProgress?: (progressRatio: number) => void;
    onEnd?: () => void;
  }
): Promise<boolean> {
  const cleanSpeakText = text.replace(/♪/g, '').replace(/\n+/g, ', ').trim();
  const estDurationSec = Math.max(
    1.6,
    lang === 'zh' ? cleanSpeakText.length * 0.32 : cleanSpeakText.split(/\s+/).length * 0.52
  );
  const baseRate = lang === 'zh' ? 0.85 : 0.9;
  const rate = options?.playbackRate ? baseRate * options.playbackRate : baseRate;

  if (!options?.awaitEnded) {
    options?.onStart?.(estDurationSec);
    speakText(cleanSpeakText, lang === 'zh' ? 'zh-CN' : 'en-US', {
      rate,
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
    }, 120);

    safetyTimer = window.setTimeout(() => {
      finish(token === ttsPlaybackToken && !globalMuted);
    }, Math.round((estDurationSec + 3) * 1000));

    speakText(cleanSpeakText, lang === 'zh' ? 'zh-CN' : 'en-US', {
      rate,
      onWordCharIndex: (idx) => {
        if (token === ttsPlaybackToken && cleanSpeakText.length > 0) {
          options?.onProgress?.(Math.min(1, idx / cleanSpeakText.length));
        }
      },
      onEnd: () => {
        finish(token === ttsPlaybackToken && !globalMuted);
      },
    });
  });
}

export async function playTtsAudio(
  text: string,
  options?: {
    lang?: 'en' | 'zh';
    singing?: boolean;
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
  text = cleanLyricsForSpeech(text);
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
    options?.onError?.(`${msg} Using built-in device teacher voice instead.`);
    if (token === ttsPlaybackToken && !globalMuted) {
      return await speakFallbackForTts(text, resolvedLang, token, options);
    }
    options?.onEnd?.();
    return false;
  }
}

export function stopSpeech() {
  teacherRunId += 1;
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
  text = cleanLyricsForSpeech(text);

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
  const match = voices.find((v) => {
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
    return (
      vLang === 'en-us' ||
      vLang === 'en-sg' ||
      vLang === 'en-gb' ||
      vLang.startsWith('en')
    );
  });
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

// ---------------------------------------------------------------------------
// Teacher-style speech: warm female voice when available, sentence-by-sentence
// delivery with lively pitch, rate and short pauses so it never sounds monotone.
// ---------------------------------------------------------------------------
let teacherRunId = 0;

const TEACHER_VOICE_HINTS_EN = [
  'samantha', 'karen', 'moira', 'tessa', 'serena', 'google us english', 'google uk english female',
  'aria', 'jenny', 'zira', 'female',
];
const TEACHER_VOICE_HINTS_ZH = [
  'tingting', 'ting-ting', 'meijia', 'mei-jia', 'sinji', 'sin-ji', 'xiaoxiao', 'xiaoyi', 'yaoyao',
  'huihui', 'google 普通话', 'google mandarin', 'female',
];

function pickTeacherVoice(lang: 'en-US' | 'zh-CN'): SpeechSynthesisVoice | undefined {
  const voices = getAvailableVoices();
  const isZhLang = lang === 'zh-CN';
  const langOk = (v: SpeechSynthesisVoice) => {
    const l = v.lang.toLowerCase().replace('_', '-');
    return isZhLang ? l.startsWith('zh') : l.startsWith('en');
  };
  const pool = voices.filter(langOk);
  const hints = isZhLang ? TEACHER_VOICE_HINTS_ZH : TEACHER_VOICE_HINTS_EN;
  for (const hint of hints) {
    const hit = pool.find((v) => v.name.toLowerCase().includes(hint));
    if (hit) return hit;
  }
  return pool[0];
}

function splitIntoSentences(text: string): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  const parts = cleaned.match(/[^.!?。！？]+[.!?。！？]*/g) || [cleaned];
  return parts.map((p) => p.trim()).filter(Boolean);
}

export function speakTeacher(
  text: string,
  lang: 'en-US' | 'zh-CN' = 'en-US',
  options?: { onEnd?: () => void }
) {
  if (globalMuted || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options?.onEnd?.();
    return;
  }
  try {
    if (window.speechSynthesis.paused) window.speechSynthesis.resume();
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }

  teacherRunId += 1;
  const runId = teacherRunId;
  const sentences = splitIntoSentences(text);
  const voice = pickTeacherVoice(lang);

  const speakAt = (idx: number) => {
    if (runId !== teacherRunId) return;
    if (idx >= sentences.length) {
      options?.onEnd?.();
      return;
    }
    const sentence = sentences[idx];
    const isQuestion = /[?？]$/.test(sentence);
    const isExclaim = /[!！]$/.test(sentence);
    const u = new SpeechSynthesisUtterance(sentence);
    u.lang = lang;
    if (voice) u.voice = voice;
    // Lively contour: excited openings, rising questions, gentle statements
    u.pitch = isQuestion ? 1.35 : isExclaim ? 1.3 : idx === 0 ? 1.25 : 1.15;
    u.rate = (lang === 'zh-CN' ? 0.82 : 0.86) + (isExclaim ? 0.04 : 0);
    u.volume = 1;
    const next = () => {
      if (runId !== teacherRunId) return;
      window.setTimeout(() => speakAt(idx + 1), isQuestion ? 700 : 280);
    };
    u.onend = next;
    u.onerror = next;
    try {
      window.speechSynthesis.speak(u);
    } catch {
      next();
    }
  };

  speakAt(0);
}
