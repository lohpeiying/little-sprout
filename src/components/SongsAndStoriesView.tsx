import React, { useEffect, useRef, useState } from 'react';
import { AgeTierId, ChildProfile, MelodyNote, PhonicsSong, VoiceRecordingItem } from '../types';
import { PHONICS_SONGS, STORIES_AND_FABLES } from '../data/curriculum';
import {
  getExactLineMelody,
  getMelodyDurationMs,
  playClapCountIn,
  playPopSound,
  playSuccessChime,
  playTambourineTap,
  playTimedMelody,
  playTone,
  playTtsAudio,
  playYourTurnChime,
  prefetchTtsAudio,
  sanitizeSingTextForSpeech,
  speakTeacherAsync,
  stopGentleMelodyBed,
  stopSoftBeatPulse,
  stopSongMelody,
  stopSpeech,
  stopTtsAudio,
} from '../utils/audio';
import { mediaDb } from '../utils/mediaDb';
import {
  BookOpen,
  Headphones,
  Loader2,
  Mic,
  Moon,
  Music,
  Pause,
  Play,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Volume2,
  Youtube,
} from 'lucide-react';

const XYLO_BARS = [
  { note: 'Do', zh: '1', freq: 523.25, color: '#E07A5F' },
  { note: 'Re', zh: '2', freq: 587.33, color: '#E89954' },
  { note: 'Mi', zh: '3', freq: 659.25, color: '#E5B84B' },
  { note: 'Fa', zh: '4', freq: 698.46, color: '#68A36D' },
  { note: 'Sol', zh: '5', freq: 783.99, color: '#3D7A5A' },
  { note: 'La', zh: '6', freq: 880.0, color: '#4B8B9E' },
  { note: 'Si', zh: '7', freq: 987.77, color: '#6B72B8' },
  { note: 'Do↑', zh: 'i', freq: 1046.5, color: '#9B6B9E' },
];

function findClosestXyloIndex(freq: number | null): number | null {
  if (!freq || freq <= 0) return null;
  let normalized = freq;
  while (normalized < 490) normalized *= 2;
  while (normalized > 1100) normalized /= 2;
  let bestIdx = 0;
  let bestDiff = Infinity;
  XYLO_BARS.forEach((bar, idx) => {
    const diff = Math.abs(bar.freq - normalized);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = idx;
    }
  });
  return bestIdx;
}

const XylophoneCanvas: React.FC<{ activeFreq: number | null }> = ({ activeFreq }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ width: 640, height: 128 });
  const [tappedIdx, setTappedIdx] = useState<number | null>(null);
  const pointerDownRef = useRef(false);
  const lastHoveredIdxRef = useRef<number | null>(null);

  const litIdx = tappedIdx !== null ? tappedIdx : findClosestXyloIndex(activeFreq);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(280, Math.floor(entry.contentRect.width));
        setSize({ width: w, height: w < 480 ? 114 : 132 });
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size.width * dpr;
    canvas.height = size.height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    const w = size.width;
    const h = size.height;

    ctx.fillStyle = '#FAF4E8';
    ctx.fillRect(0, 0, w, h);

    // Wooden base rails
    ctx.fillStyle = '#D9C6AB';
    ctx.fillRect(14, h * 0.28, w - 28, 7);
    ctx.fillRect(14, h * 0.72, w - 28, 7);

    const gap = 8;
    const barW = (w - 24 - gap * (XYLO_BARS.length - 1)) / XYLO_BARS.length;

    XYLO_BARS.forEach((bar, idx) => {
      const x = 12 + idx * (barW + gap);
      const shrink = idx * 2.4;
      const barH = h - 22 - shrink;
      const y = (h - barH) / 2;
      const isLit = litIdx === idx;

      ctx.fillStyle = bar.color;
      ctx.globalAlpha = isLit ? 1 : 0.82;
      ctx.beginPath();
      ctx.roundRect(x, y, barW, barH, 10);
      ctx.fill();
      ctx.globalAlpha = 1;

      if (isLit) {
        ctx.strokeStyle = '#FFFDF7';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // Mallet pin circles
      ctx.fillStyle = '#FFFDF7';
      ctx.beginPath();
      ctx.arc(x + barW / 2, y + 12, 3, 0, Math.PI * 2);
      ctx.arc(x + barW / 2, y + barH - 12, 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${w < 460 ? 11 : 13}px "Outfit", sans-serif`;
      ctx.fillText(bar.note, x + barW / 2, h / 2 - 7);
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.fillText(bar.zh, x + barW / 2, h / 2 + 10);
    });

    ctx.restore();
  }, [size, litIdx]);

  const hitBarAtClientX = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const barIdx = Math.min(
      XYLO_BARS.length - 1,
      Math.max(0, Math.floor((x / rect.width) * XYLO_BARS.length))
    );
    if (lastHoveredIdxRef.current === barIdx) return;
    lastHoveredIdxRef.current = barIdx;
    const bar = XYLO_BARS[barIdx];
    playTone(bar.freq, 260, 'sine', 0.14);
    setTappedIdx(barIdx);
    window.setTimeout(() => {
      setTappedIdx((cur) => (cur === barIdx ? null : cur));
    }, 240);
  };

  return (
    <div ref={containerRef} className="w-full rounded-xl border border-[#E8DFD1] overflow-hidden select-none">
      <canvas
        ref={canvasRef}
        style={{ width: `${size.width}px`, height: `${size.height}px` }}
        onPointerDown={(e) => {
          pointerDownRef.current = true;
          lastHoveredIdxRef.current = null;
          hitBarAtClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (pointerDownRef.current) hitBarAtClientX(e.clientX);
        }}
        onPointerUp={() => {
          pointerDownRef.current = false;
          lastHoveredIdxRef.current = null;
        }}
        onPointerLeave={() => {
          pointerDownRef.current = false;
          lastHoveredIdxRef.current = null;
        }}
        className="block w-full cursor-pointer touch-none"
      />
    </div>
  );
};

interface SongsAndStoriesViewProps {
  activeChild: ChildProfile;
  onAwardStars: (stars: number) => void;
}

export const SongsAndStoriesView: React.FC<SongsAndStoriesViewProps> = ({
  activeChild,
  onAwardStars,
}) => {
  const [selectedTier, setSelectedTier] = useState<AgeTierId>(activeChild.ageTier);
  const [songLang, setSongLang] = useState<'en' | 'zh' | 'both'>('both');
  const [perSongLang, setPerSongLang] = useState<Record<string, 'en' | 'zh' | 'both'>>({});

  // Song playback state (interactive karaoke & interactive teacher sing-along)
  const [playingSongId, setPlayingSongId] = useState<string | null>(null);
  const [songPlayMode, setSongPlayMode] = useState<'karaoke' | 'teacher' | 'listenFull' | null>(null);
  const [teacherEchoMode, setTeacherEchoMode] = useState<boolean>(true);
  const [teacherPhase, setTeacherPhase] = useState<'listening' | 'yourTurn' | null>(null);
  const [activeLyricIdx, setActiveLyricIdx] = useState<number>(-1);
  const [activeBeatPulse, setActiveBeatPulse] = useState(0);
  const [activeNoteFreq, setActiveNoteFreq] = useState<number | null>(null);
  const [tempoSlow, setTempoSlow] = useState(false);
  const [audioOnlyMode, setAudioOnlyMode] = useState(false);
  const [showYoutubePlaylist, setShowYoutubePlaylist] = useState(false);

  // Expressive reading voice state
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [voiceError, setVoiceError] = useState('');

  // Read-along story / rhyme state (age-segmented!)
  const [storyTier, setStoryTier] = useState<AgeTierId>(activeChild.ageTier);
  const [selectedStoryId, setSelectedStoryId] = useState<string>(
    STORIES_AND_FABLES.find((s) => s.ageTier === activeChild.ageTier)?.id ||
      STORIES_AND_FABLES[0].id
  );
  const [isReading, setIsReading] = useState(false);
  const [rhymeListenFull, setRhymeListenFull] = useState(false);
  const [rhymeMode, setRhymeMode] = useState<'karaoke' | 'singAlong' | 'teacher'>('karaoke');
  const [rhymeEchoMode, setRhymeEchoMode] = useState<boolean>(true);
  const [rhymeSingPhase, setRhymeSingPhase] = useState<'listening' | 'yourTurn' | 'slowPinyin' | null>(null);
  const [activeLineIdx, setActiveLineIdx] = useState<number>(-1);
  const [activeWordIdx, setActiveWordIdx] = useState<number>(-1);
  const [storyLang, setStoryLang] = useState<'en' | 'zh' | 'both'>('both');

  // Record Child Singing Studio state
  const [isRecordingSong, setIsRecordingSong] = useState(false);
  const [singingTitle, setSingingTitle] = useState<string>(
    PHONICS_SONGS.find((s) => s.ageTier === activeChild.ageTier)?.title || PHONICS_SONGS[0].title
  );
  const [studioLang, setStudioLang] = useState<'en' | 'zh' | 'both'>('both');
  const [studioPlayMode, setStudioPlayMode] = useState<'fullSong' | 'musicOnly' | null>(null);
  const [studioActiveLineIdx, setStudioActiveLineIdx] = useState<number>(-1);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [savedSongs, setSavedSongs] = useState<VoiceRecordingItem[]>([]);
  const [micError, setMicError] = useState('');
  const [singSavedNotice, setSingSavedNotice] = useState('');

  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number>(0);
  const playbackTokenRef = useRef<number>(0);
  const echoTurnResolveRef = useRef<((action: 'next' | 'repeat') => void) | null>(null);
  const rhymeEchoResolveRef = useRef<((action: 'next' | 'repeat') => void) | null>(null);
  const rhymeAutoTimerRef = useRef<number | null>(null);
  const teacherEchoModeRef = useRef<boolean>(teacherEchoMode);
  teacherEchoModeRef.current = teacherEchoMode;
  const rhymeEchoModeRef = useRef<boolean>(rhymeEchoMode);
  rhymeEchoModeRef.current = rhymeEchoMode;

  useEffect(() => {
    setSelectedTier(activeChild.ageTier);
    setStoryTier(activeChild.ageTier);
    const firstSong = PHONICS_SONGS.find((s) => s.ageTier === activeChild.ageTier);
    if (firstSong) setSingingTitle(firstSong.title);
    const firstStory = STORIES_AND_FABLES.find((s) => s.ageTier === activeChild.ageTier);
    if (firstStory) setSelectedStoryId(firstStory.id);
  }, [activeChild.id, activeChild.ageTier]);

  const refreshSavedSongs = async () => {
    const all = await mediaDb.getVoices();
    setSavedSongs(
      all.filter((v) => v.childId === activeChild.id && v.kind === 'singing')
    );
  };

  useEffect(() => {
    refreshSavedSongs();
  }, [activeChild.id]);

  useEffect(() => {
    return () => {
      playbackTokenRef.current += 1;
      if (rhymeAutoTimerRef.current !== null) {
        window.clearTimeout(rhymeAutoTimerRef.current);
        rhymeAutoTimerRef.current = null;
      }
      echoTurnResolveRef.current?.('next');
      echoTurnResolveRef.current = null;
      rhymeEchoResolveRef.current?.('next');
      rhymeEchoResolveRef.current = null;
      stopSongMelody();
      stopSpeech();
      stopTtsAudio();
      stopSoftBeatPulse();
      stopGentleMelodyBed();
      cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const songs = PHONICS_SONGS.filter((s) => s.ageTier === selectedTier);
  const storiesForTier = STORIES_AND_FABLES.filter((s) => s.ageTier === storyTier);
  const currentStory =
    storiesForTier.find((s) => s.id === selectedStoryId) ||
    storiesForTier[0] ||
    STORIES_AND_FABLES[0];

  const getLyricIndexForBeats = (lyrics: { beats: number }[], elapsedBeats: number) => {
    let acc = 0;
    for (let i = 0; i < lyrics.length; i++) {
      acc += lyrics[i].beats;
      if (elapsedBeats < acc) return i;
    }
    return lyrics.length - 1;
  };

  const stopAllPlayback = () => {
    playbackTokenRef.current += 1;
    if (rhymeAutoTimerRef.current !== null) {
      window.clearTimeout(rhymeAutoTimerRef.current);
      rhymeAutoTimerRef.current = null;
    }
    echoTurnResolveRef.current?.('next');
    echoTurnResolveRef.current = null;
    rhymeEchoResolveRef.current?.('next');
    rhymeEchoResolveRef.current = null;
    stopSongMelody();
    stopSpeech();
    stopTtsAudio();
    stopSoftBeatPulse();
    stopGentleMelodyBed();
    setPlayingSongId(null);
    setSongPlayMode(null);
    setTeacherPhase(null);
    setActiveLyricIdx(-1);
    setActiveNoteFreq(null);
    setIsReading(false);
    setRhymeListenFull(false);
    setRhymeSingPhase(null);
    setActiveLineIdx(-1);
    setActiveWordIdx(-1);
    setStudioPlayMode(null);
    setStudioActiveLineIdx(-1);
    setVoiceLoading(false);
  };

  // Mode A for Songs: Clean Musical Karaoke + Interactive Beat Tap
  const toggleSongKaraoke = (song: PhonicsSong) => {
    if (playingSongId === song.id && songPlayMode === 'karaoke') {
      stopAllPlayback();
      return;
    }

    stopAllPlayback();
    setVoiceError('');
    setPlayingSongId(song.id);
    setSongPlayMode('karaoke');
    setSingingTitle(song.title);
    setActiveLyricIdx(0);

    const playBpm = Math.max(60, Math.round(song.bpm * (tempoSlow ? 0.72 : 1)));
    playTimedMelody(song.melody, playBpm, {
      loop: false,
      withBeat: false,
      withHarmony: true,
      withVocalLead: true,
      volume: 0.145,
      onNote: (noteIdx, elapsedBeats) => {
        setActiveBeatPulse(noteIdx);
        const freq = song.melody[noteIdx]?.freq || 0;
        setActiveNoteFreq(freq > 0 ? freq : null);
        setActiveLyricIdx(getLyricIndexForBeats(song.lyrics, elapsedBeats));
      },
      onComplete: () => {
        setPlayingSongId(null);
        setSongPlayMode(null);
        setActiveLyricIdx(-1);
        setActiveNoteFreq(null);
        onAwardStars(2);
      },
    });
  };

  const getLineMelodySlice = (
    melody: MelodyNote[] | undefined,
    lineIdx: number,
    totalLines: number
  ): number[] => {
    if (!melody || melody.length === 0) return [523.25, 659.25, 783.99];
    const perLine = Math.max(2, Math.floor(melody.length / Math.max(1, totalLines)));
    const start = (lineIdx * perLine) % melody.length;
    const slice: number[] = [];
    for (let j = 0; j < Math.min(4, melody.length); j++) {
      const f = melody[(start + j) % melody.length]?.freq;
      if (f && f > 0) slice.push(f);
    }
    return slice.length > 0 ? slice : [523.25, 659.25, 783.99];
  };

  const getClassroomActionCue = (title: string, lineIdx: number, lang: 'en' | 'zh' | 'both') => {
    const t = title.toLowerCase();
    const isZhOnly = lang === 'zh';
    if (t.includes('twinkle') || t.includes('star')) {
      return isZhOnly
        ? '✨ 老师提示：伸出小手，像小星星一样一闪一闪地扭动手指！'
        : '✨ Teacher Action: Wiggle your fingers high in the sky like twinkling stars!';
    }
    if (t.includes('bus') || t.includes('wheel')) {
      return isZhOnly
        ? '🚌 老师提示：举起双手，像巴士车轮一样转圈圈吧！'
        : '🚌 Teacher Action: Roll your arms round and round like big bus wheels!';
    }
    if (t.includes('tiger')) {
      return isZhOnly
        ? '🐯 老师提示：伸出可爱的小老虎爪子，跟着节拍摇摆！'
        : '🐯 Teacher Action: Show your playful tiger paws and sway to the rhythm!';
    }
    if (t.includes('abc') || t.includes('letter') || t.includes('phonics')) {
      return isZhOnly
        ? '👏 老师提示：每唱一个音，就跟着老师拍一下手！'
        : '👏 Teacher Action: Clap your hands softly on every sound and letter!';
    }
    const genericEn = [
      '👏 Teacher Action: Clap your hands gently to the beat!',
      '😊 Teacher Action: Sing with a big bright smile!',
      '🙌 Teacher Action: Sway side to side like a happy tree!',
    ];
    const genericZh = [
      '👏 老师提示：跟着节拍轻轻拍拍小手吧！',
      '😊 老师提示：扬起大大的笑脸，跟老师一起唱！',
      '🙌 老师提示：像快乐的小树苗一样左右摇摆吧！',
    ];
    return (isZhOnly ? genericZh : genericEn)[lineIdx % 3];
  };

  // Helper: cleanly speak/sing EN, ZH, or both sequentially with exact synced line melody
  const playBilingualLineCleanly = async (
    enText: string,
    zhText: string,
    langChoice: 'en' | 'zh' | 'both',
    singing: boolean,
    token: number,
    onUnitProgress?: (unit: 'en' | 'zh', ratio: number) => void,
    playbackRate?: number,
    enSongTitle?: string,
    zhSongTitle?: string,
    melodyCue?: number[],
    lineMelodyNotes?: MelodyNote[],
    melodyBpm = 108
  ): Promise<boolean> => {
    const cleanEn = sanitizeSingTextForSpeech(enText);
    const ttsMode = singing ? 'singAlong' : 'standard';
    const resolvedMelodyCue =
      lineMelodyNotes && lineMelodyNotes.length > 0
        ? lineMelodyNotes.map((n) => n.freq).filter((f) => f > 0)
        : melodyCue;

    const startLineAccompaniment = () => {
      if (!singing || !lineMelodyNotes || lineMelodyNotes.length === 0) return;
      playTimedMelody(lineMelodyNotes, melodyBpm, {
        loop: false,
        withBeat: false,
        withHarmony: true,
        withVocalLead: true,
        volume: 0.105,
        onNote: (noteIdx) => {
          if (playbackTokenRef.current === token) {
            setActiveBeatPulse(noteIdx);
            const freq = lineMelodyNotes[noteIdx]?.freq || 0;
            setActiveNoteFreq(freq > 0 ? freq : null);
          }
        },
        onComplete: () => {
          if (playbackTokenRef.current === token) {
            setActiveNoteFreq(null);
          }
        },
      });
    };

    if (langChoice === 'en' || langChoice === 'both') {
      if (playbackTokenRef.current !== token) return false;
      startLineAccompaniment();
      const ok = await playTtsAudio(cleanEn, {
        lang: 'en',
        singing,
        melodyCue: resolvedMelodyCue,
        ttsMode,
        songTitle: singing ? enSongTitle : undefined,
        voiceName: 'Kore',
        playbackRate,
        awaitEnded: true,
        onLoadingChange: setVoiceLoading,
        onProgress: (r) => onUnitProgress?.('en', r),
        onError: setVoiceError,
      });
      stopSongMelody();
      if (!ok || playbackTokenRef.current !== token) return false;
      if (langChoice === 'both') {
        await new Promise((r) => setTimeout(r, 240));
      }
    }

    if (langChoice === 'zh' || langChoice === 'both') {
      if (playbackTokenRef.current !== token) return false;
      startLineAccompaniment();
      const ok = await playTtsAudio(zhText, {
        lang: 'zh',
        singing,
        melodyCue: resolvedMelodyCue,
        ttsMode,
        songTitle: singing ? zhSongTitle || enSongTitle : undefined,
        voiceName: 'Zephyr',
        playbackRate,
        awaitEnded: true,
        onLoadingChange: setVoiceLoading,
        onProgress: (r) => onUnitProgress?.('zh', r),
        onError: setVoiceError,
      });
      stopSongMelody();
      if (!ok || playbackTokenRef.current !== token) return false;
    }

    return true;
  };

  // Play a clean, melodious instrumental + vocal-guide echo gap so the child can sing on tune
  const runChildEchoTurnGap = async (
    lineMelodyNotes: MelodyNote[],
    melodyBpm: number,
    token: number,
    resolveRef: React.MutableRefObject<((action: 'next' | 'repeat') => void) | null>,
    timerRef?: React.MutableRefObject<number | null>
  ): Promise<'next' | 'repeat'> => {
    playYourTurnChime();
    await new Promise((r) => setTimeout(r, 240));
    if (playbackTokenRef.current !== token) return 'next';

    const gapDurationMs = Math.max(
      3200,
      Math.min(5400, getMelodyDurationMs(lineMelodyNotes, melodyBpm) + 850)
    );

    playTimedMelody(lineMelodyNotes, melodyBpm, {
      loop: false,
      withBeat: false,
      withHarmony: true,
      withVocalLead: true,
      volume: 0.135,
      onNote: (noteIdx) => {
        if (playbackTokenRef.current === token) {
          setActiveBeatPulse(noteIdx);
          const freq = lineMelodyNotes[noteIdx]?.freq || 0;
          setActiveNoteFreq(freq > 0 ? freq : null);
        }
      },
      onComplete: () => {
        if (playbackTokenRef.current === token) {
          setActiveNoteFreq(null);
        }
      },
    });

    const action = await new Promise<'next' | 'repeat'>((resolve) => {
      resolveRef.current = resolve;
      const tid = window.setTimeout(() => {
        if (timerRef) timerRef.current = null;
        if (resolveRef.current === resolve) {
          resolveRef.current = null;
          resolve('next');
        }
      }, gapDurationMs);
      if (timerRef) timerRef.current = tid;
    });

    stopSongMelody();
    setActiveNoteFreq(null);
    return action;
  };

  // Continuous full-verse Teacher Singing with synchronized line melody & prefetching
  const playContinuousVerseSingAlong = async (
    lines: { en: string; zh: string; beats?: number }[],
    startIdx: number,
    langChoice: 'en' | 'zh' | 'both',
    enSongTitle: string,
    zhSongTitle: string,
    token: number,
    playbackRate: number,
    onLineProgress: (lineIdx: number, unit: 'en' | 'zh', lineRatio: number) => void,
    melody?: MelodyNote[],
    melodyBpm = 108
  ): Promise<boolean> => {
    for (let idx = startIdx; idx < lines.length; idx++) {
      if (playbackTokenRef.current !== token) return false;
      const line = lines[idx];
      onLineProgress(idx, 'en', 0);

      // Prefetch next line in background
      const nextLine = lines[idx + 1];
      if (nextLine) {
        if (langChoice === 'en' || langChoice === 'both') {
          prefetchTtsAudio(sanitizeSingTextForSpeech(nextLine.en), {
            lang: 'en',
            singing: true,
            ttsMode: 'singAlong',
            songTitle: enSongTitle,
            voiceName: 'Kore',
          });
        }
        if (langChoice === 'zh' || langChoice === 'both') {
          prefetchTtsAudio(nextLine.zh, {
            lang: 'zh',
            singing: true,
            ttsMode: 'singAlong',
            songTitle: zhSongTitle || enSongTitle,
            voiceName: 'Zephyr',
          });
        }
      }

      const lineCue = getLineMelodySlice(melody, idx, lines.length);
      const lineNotes = getExactLineMelody(melody, lines, idx);
      const ok = await playBilingualLineCleanly(
        line.en,
        line.zh,
        langChoice,
        true,
        token,
        (unit, ratio) => onLineProgress(idx, unit, ratio),
        playbackRate,
        enSongTitle,
        zhSongTitle,
        lineCue,
        lineNotes,
        melodyBpm
      );
      if (!ok || playbackTokenRef.current !== token) return false;

      // Gentle musical breath pause between lines
      if (idx < lines.length - 1 && playbackTokenRef.current === token) {
        await new Promise((r) => setTimeout(r, 380));
      }
    }
    return true;
  };

  // Mode B for Songs: Interactive Teacher Sing-Along (Continuous full song OR line-by-line Echo Turn)
  const startTeacherSongFromLine = async (
    song: PhonicsSong,
    startIdx = 0,
    langOverride?: 'en' | 'zh' | 'both',
    forceFull = false
  ) => {
    stopAllPlayback();
    const token = ++playbackTokenRef.current;
    const effectiveLang = langOverride ?? perSongLang[song.id] ?? songLang;
    const beatBpm = Math.max(60, Math.round(song.bpm * (tempoSlow ? 0.78 : 1)));
    const speechRate = tempoSlow ? 0.86 : 1;

    setVoiceError('');
    setPlayingSongId(song.id);
    setSongPlayMode(forceFull ? 'listenFull' : 'teacher');
    setSingingTitle(song.title);

    if (startIdx === 0 && !forceFull) {
      setActiveLyricIdx(0);
      setTeacherPhase('listening');
      await playClapCountIn();
      if (playbackTokenRef.current !== token) return;
    }

    if (forceFull || !teacherEchoModeRef.current) {
      setActiveLyricIdx(startIdx);
      setTeacherPhase('listening');
      const ok = await playContinuousVerseSingAlong(
        song.lyrics,
        startIdx,
        effectiveLang,
        song.title,
        song.chineseTitle,
        token,
        speechRate,
        (lineIdx) => setActiveLyricIdx(lineIdx),
        song.melody,
        beatBpm
      );
      if (!ok || playbackTokenRef.current !== token) {
        stopSongMelody();
        setPlayingSongId(null);
        setSongPlayMode(null);
        setTeacherPhase(null);
        setActiveNoteFreq(null);
        return;
      }
    } else {
      const prefetchSongLine = (idx: number) => {
        const nextLine = song.lyrics[idx];
        if (!nextLine) return;
        if (effectiveLang === 'en' || effectiveLang === 'both') {
          prefetchTtsAudio(sanitizeSingTextForSpeech(nextLine.en), {
            lang: 'en',
            singing: true,
            ttsMode: 'singAlong',
            songTitle: song.title,
            voiceName: 'Kore',
          });
        }
        if (effectiveLang === 'zh' || effectiveLang === 'both') {
          prefetchTtsAudio(nextLine.zh, {
            lang: 'zh',
            singing: true,
            ttsMode: 'singAlong',
            songTitle: song.chineseTitle,
            voiceName: 'Zephyr',
          });
        }
      };

      let i = startIdx;
      while (i < song.lyrics.length) {
        if (playbackTokenRef.current !== token) return;
        const line = song.lyrics[i];
        setActiveLyricIdx(i);
        setTeacherPhase('listening');
        prefetchSongLine(i + 1);

        const lineCue = getLineMelodySlice(song.melody, i, song.lyrics.length);
        const lineNotes = getExactLineMelody(song.melody, song.lyrics, i);
        const ok = await playBilingualLineCleanly(
          line.en,
          line.zh,
          effectiveLang,
          true,
          token,
          undefined,
          speechRate,
          song.title,
          song.chineseTitle,
          lineCue,
          lineNotes,
          beatBpm
        );
        if (!ok || playbackTokenRef.current !== token) {
          stopSongMelody();
          setPlayingSongId(null);
          setSongPlayMode(null);
          setTeacherPhase(null);
          setActiveNoteFreq(null);
          return;
        }

        if (teacherEchoModeRef.current && playbackTokenRef.current === token) {
          setTeacherPhase('yourTurn');
          const action = await runChildEchoTurnGap(
            lineNotes,
            beatBpm,
            token,
            echoTurnResolveRef
          );
          if (playbackTokenRef.current !== token) return;
          if (action === 'repeat') {
            continue;
          }
        }

        i += 1;
      }
    }

    if (playbackTokenRef.current === token) {
      stopSongMelody();
      playSuccessChime();
      if (!forceFull) {
        const finaleText =
          effectiveLang === 'zh'
            ? `哇，${activeChild.name}唱得太棒了！给你一个大大的掌声！`
            : `Hooray, ${activeChild.name}! Wonderful singing!`;
        void speakTeacherAsync(finaleText, effectiveLang === 'zh' ? 'zh-CN' : 'en-US');
      }
      setPlayingSongId(null);
      setSongPlayMode(null);
      setTeacherPhase(null);
      setActiveLyricIdx(-1);
      setActiveNoteFreq(null);
      onAwardStars(2);
    }
  };

  const toggleSongTeacherGuide = (song: PhonicsSong, langOverride?: 'en' | 'zh' | 'both') => {
    if (playingSongId === song.id && songPlayMode === 'teacher' && !langOverride) {
      stopAllPlayback();
      return;
    }
    startTeacherSongFromLine(song, 0, langOverride, false);
  };

  const toggleSongFullPreview = (song: PhonicsSong) => {
    if (playingSongId === song.id && songPlayMode === 'listenFull') {
      stopAllPlayback();
      return;
    }
    startTeacherSongFromLine(song, 0, undefined, true);
  };

  const handleAdvanceEchoTurn = () => {
    playPopSound();
    stopSongMelody();
    onAwardStars(1);
    if (teacherPhase === 'yourTurn' && echoTurnResolveRef.current) {
      const resolve = echoTurnResolveRef.current;
      echoTurnResolveRef.current = null;
      resolve('next');
    }
  };

  const handleTeacherRepeatCurrentLine = () => {
    playPopSound();
    stopSongMelody();
    if (echoTurnResolveRef.current) {
      const resolve = echoTurnResolveRef.current;
      echoTurnResolveRef.current = null;
      resolve('repeat');
    } else if (playingSongId && activeLyricIdx >= 0) {
      const song = PHONICS_SONGS.find((s) => s.id === playingSongId);
      if (song) startTeacherSongFromLine(song, activeLyricIdx);
    }
  };

  const speakSingleLineWarmly = async (
    enText: string,
    zhText: string,
    langChoice: 'en' | 'zh' | 'both',
    enSongTitle?: string,
    zhSongTitle?: string,
    lineNotes?: MelodyNote[],
    melodyBpm?: number
  ) => {
    stopAllPlayback();
    const token = ++playbackTokenRef.current;
    setVoiceError('');
    await playBilingualLineCleanly(
      enText,
      zhText,
      langChoice,
      true,
      token,
      undefined,
      undefined,
      enSongTitle,
      zhSongTitle,
      undefined,
      lineNotes,
      melodyBpm
    );
  };

  const getZhPinyinPairs = (zh: string, pinyin: string) => {
    const chars = zh.match(/[\u4e00-\u9fff]/g) || [];
    const syllables = pinyin
      .replace(/[，。！？、,!?.—\-:：；;]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    return chars.map((char, idx) => ({
      char,
      pinyin: syllables[idx] || '',
    }));
  };

  const speakSingleZhChar = async (char: string) => {
    if (rhymeAutoTimerRef.current !== null) {
      window.clearTimeout(rhymeAutoTimerRef.current);
      rhymeAutoTimerRef.current = null;
    }
    setVoiceError('');
    await playTtsAudio(char, {
      lang: 'zh',
      singing: false,
      ttsMode: 'phonicsSlow',
      voiceName: 'Zephyr',
      onLoadingChange: setVoiceLoading,
      onError: setVoiceError,
    });
  };

  const speakSingleEnWord = async (word: string) => {
    const cleanWord = word.replace(/[^a-zA-Z0-9'-]/g, '');
    if (!cleanWord) return;
    if (rhymeAutoTimerRef.current !== null) {
      window.clearTimeout(rhymeAutoTimerRef.current);
      rhymeAutoTimerRef.current = null;
    }
    setVoiceError('');
    await playTtsAudio(cleanWord, {
      lang: 'en',
      singing: false,
      ttsMode: 'phonicsSlow',
      voiceName: 'Kore',
      onLoadingChange: setVoiceLoading,
      onError: setVoiceError,
    });
  };

  const startRhymeSingAlongFromLine = async (
    story: typeof currentStory,
    startIdx = 0,
    langOverride?: 'en' | 'zh' | 'both',
    forceFull = false
  ) => {
    stopAllPlayback();
    const token = ++playbackTokenRef.current;
    const effectiveLang = langOverride ?? storyLang;
    const speechRate = tempoSlow ? 0.86 : 1;
    setVoiceError('');
    setIsReading(true);
    setRhymeListenFull(forceFull);
    setActiveLineIdx(startIdx);
    setActiveWordIdx(0);

    if (startIdx === 0 && !forceFull) {
      await playClapCountIn();
      if (playbackTokenRef.current !== token) return;
    }

    const melodyNotes = story.melody || PHONICS_SONGS[0].melody;
    const melodyBpm = Math.max(60, Math.round((story.bpm || 104) * (tempoSlow ? 0.78 : 1)));

    if (forceFull || !rhymeEchoModeRef.current) {
      setRhymeSingPhase('listening');
      const ok = await playContinuousVerseSingAlong(
        story.lines,
        startIdx,
        effectiveLang,
        story.title,
        story.chineseTitle,
        token,
        speechRate,
        (lineIdx, unit, lineRatio) => {
          setActiveLineIdx(lineIdx);
          const targetLine = story.lines[lineIdx];
          if (!targetLine) return;
          if (unit === 'en') {
            const enUnits = targetLine.en.split(' ').length;
            setActiveWordIdx(Math.min(enUnits - 1, Math.max(0, Math.floor(lineRatio * enUnits))));
          } else {
            const zhUnits = (targetLine.zh.match(/[\u4e00-\u9fff]/g) || Array.from(targetLine.zh)).length;
            setActiveWordIdx(Math.min(zhUnits - 1, Math.max(0, Math.floor(lineRatio * zhUnits))));
          }
        },
        melodyNotes,
        melodyBpm
      );

      if (!ok || playbackTokenRef.current !== token) {
        stopSongMelody();
        setIsReading(false);
        setRhymeListenFull(false);
        setRhymeSingPhase(null);
        setActiveNoteFreq(null);
        return;
      }
    } else {
      let lIdx = startIdx;
      while (lIdx < story.lines.length) {
        if (playbackTokenRef.current !== token) return;
        const line = story.lines[lIdx];
        setActiveLineIdx(lIdx);
        setActiveWordIdx(0);
        setRhymeSingPhase('listening');

        const nextRhymeLine = story.lines[lIdx + 1];
        if (nextRhymeLine) {
          if (effectiveLang === 'en' || effectiveLang === 'both') {
            prefetchTtsAudio(sanitizeSingTextForSpeech(nextRhymeLine.en), {
              lang: 'en',
              singing: true,
              ttsMode: 'singAlong',
              songTitle: story.title,
              voiceName: 'Kore',
            });
          }
          if (effectiveLang === 'zh' || effectiveLang === 'both') {
            prefetchTtsAudio(nextRhymeLine.zh, {
              lang: 'zh',
              singing: true,
              ttsMode: 'singAlong',
              songTitle: story.chineseTitle,
              voiceName: 'Zephyr',
            });
          }
        }

        const enUnits = line.en.split(' ').length;
        const zhUnits = (line.zh.match(/[\u4e00-\u9fff]/g) || Array.from(line.zh)).length;
        const lineCue = getLineMelodySlice(melodyNotes, lIdx, story.lines.length);
        const lineNotes = getExactLineMelody(melodyNotes, story.lines, lIdx);
        const ok = await playBilingualLineCleanly(
          line.en,
          line.zh,
          effectiveLang,
          true,
          token,
          (unit, ratio) => {
            if (playbackTokenRef.current !== token) return;
            if (unit === 'en') {
              setActiveWordIdx(Math.min(enUnits - 1, Math.max(0, Math.floor(ratio * enUnits))));
            } else {
              setActiveWordIdx(Math.min(zhUnits - 1, Math.max(0, Math.floor(ratio * zhUnits))));
            }
          },
          speechRate,
          story.title,
          story.chineseTitle,
          lineCue,
          lineNotes,
          melodyBpm
        );

        if (!ok || playbackTokenRef.current !== token) {
          stopSongMelody();
          setIsReading(false);
          setRhymeSingPhase(null);
          setActiveNoteFreq(null);
          return;
        }

        if (rhymeEchoModeRef.current && playbackTokenRef.current === token) {
          setRhymeSingPhase('yourTurn');
          const action = await runChildEchoTurnGap(
            lineNotes,
            melodyBpm,
            token,
            rhymeEchoResolveRef,
            rhymeAutoTimerRef
          );
          if (playbackTokenRef.current !== token) return;
          if (action === 'repeat') {
            continue;
          }
        }

        lIdx += 1;
      }
    }

    if (playbackTokenRef.current === token) {
      stopSongMelody();
      playSuccessChime();
      if (!forceFull) {
        const finaleText =
          effectiveLang === 'zh'
            ? `哇，${activeChild.name}唱得太好听啦！给你一个大赞！`
            : `Hooray, ${activeChild.name}! You sang like a star!`;
        void speakTeacherAsync(finaleText, effectiveLang === 'zh' ? 'zh-CN' : 'en-US');
      }
      setIsReading(false);
      setRhymeListenFull(false);
      setRhymeSingPhase(null);
      setActiveLineIdx(-1);
      setActiveWordIdx(-1);
      setActiveNoteFreq(null);
      onAwardStars(2);
    }
  };

  const handleRhymeAdvanceTurn = () => {
    playPopSound();
    stopSongMelody();
    onAwardStars(1);
    if (rhymeAutoTimerRef.current !== null) {
      window.clearTimeout(rhymeAutoTimerRef.current);
      rhymeAutoTimerRef.current = null;
    }
    if (rhymeEchoResolveRef.current) {
      const resolve = rhymeEchoResolveRef.current;
      rhymeEchoResolveRef.current = null;
      resolve('next');
    }
  };

  const handleRhymeRepeatLine = () => {
    playPopSound();
    stopSongMelody();
    if (rhymeAutoTimerRef.current !== null) {
      window.clearTimeout(rhymeAutoTimerRef.current);
      rhymeAutoTimerRef.current = null;
    }
    if (rhymeEchoResolveRef.current) {
      const resolve = rhymeEchoResolveRef.current;
      rhymeEchoResolveRef.current = null;
      resolve('repeat');
    } else if (isReading && rhymeMode === 'singAlong' && activeLineIdx >= 0) {
      startRhymeSingAlongFromLine(currentStory, activeLineIdx);
    }
  };

  const handleRhymeSlowPractice = async () => {
    if (activeLineIdx < 0 || !currentStory.lines[activeLineIdx]) return;
    const lineIdx = activeLineIdx;
    const line = currentStory.lines[lineIdx];
    const inEchoWait = Boolean(rhymeEchoResolveRef.current);
    if (rhymeAutoTimerRef.current !== null) {
      window.clearTimeout(rhymeAutoTimerRef.current);
      rhymeAutoTimerRef.current = null;
    }
    if (!inEchoWait) {
      playbackTokenRef.current += 1;
    }
    const token = playbackTokenRef.current;
    stopSongMelody();
    setIsReading(true);
    setActiveLineIdx(lineIdx);
    setRhymeSingPhase('slowPinyin');
    setVoiceError('');

    const enUnits = line.en.split(' ').length;
    const zhUnits = (line.zh.match(/[\u4e00-\u9fff]/g) || Array.from(line.zh)).length;

    if (storyLang === 'en' || storyLang === 'both') {
      await playTtsAudio(sanitizeSingTextForSpeech(line.en), {
        lang: 'en',
        singing: false,
        ttsMode: 'phonicsSlow',
        voiceName: 'Kore',
        awaitEnded: true,
        onLoadingChange: setVoiceLoading,
        onProgress: (ratio) => {
          if (playbackTokenRef.current === token) {
            setActiveWordIdx(Math.min(enUnits - 1, Math.max(0, Math.floor(ratio * enUnits))));
          }
        },
        onError: setVoiceError,
      });
    }
    if (playbackTokenRef.current === token && (storyLang === 'zh' || storyLang === 'both')) {
      await playTtsAudio(line.zh, {
        lang: 'zh',
        singing: false,
        ttsMode: 'phonicsSlow',
        voiceName: 'Zephyr',
        awaitEnded: true,
        onLoadingChange: setVoiceLoading,
        onProgress: (ratio) => {
          if (playbackTokenRef.current === token) {
            setActiveWordIdx(Math.min(zhUnits - 1, Math.max(0, Math.floor(ratio * zhUnits))));
          }
        },
        onError: setVoiceError,
      });
    }
    if (playbackTokenRef.current === token) {
      if (inEchoWait) {
        setRhymeSingPhase('yourTurn');
        const lineNotes = getExactLineMelody(
          currentStory.melody || PHONICS_SONGS[0].melody,
          currentStory.lines,
          lineIdx
        );
        playTimedMelody(lineNotes, currentStory.bpm || 104, {
          loop: false,
          withBeat: false,
          withHarmony: true,
          withVocalLead: true,
          volume: 0.13,
          onNote: (step) => {
            if (playbackTokenRef.current === token) setActiveBeatPulse(step);
          },
        });
      } else {
        setIsReading(false);
        setRhymeSingPhase(null);
      }
    }
  };

  // Nursery Rhymes & Fables playback (Karaoke Interactive, EN/ZH Teacher Sing-Along, OR Teacher Read-Along)
  const handleToggleStoryPlayback = async () => {
    if (isReading) {
      stopAllPlayback();
      return;
    }

    if (rhymeMode === 'singAlong') {
      await startRhymeSingAlongFromLine(currentStory, 0);
      return;
    }

    stopAllPlayback();
    const token = ++playbackTokenRef.current;
    setVoiceError('');
    setIsReading(true);
    setActiveLineIdx(0);
    setActiveWordIdx(0);

    if (rhymeMode === 'karaoke' && currentStory.melody && currentStory.bpm) {
      const lineBeats = currentStory.lines.map((l) => ({ beats: l.beats || 6 }));
      const playBpm = Math.max(60, Math.round(currentStory.bpm * (tempoSlow ? 0.72 : 1)));
      playTimedMelody(currentStory.melody, playBpm, {
        loop: false,
        withBeat: false,
        withHarmony: true,
        withVocalLead: true,
        volume: 0.145,
        onNote: (noteIdx, elapsedBeats) => {
          setActiveBeatPulse(noteIdx);
          const freq = currentStory.melody?.[noteIdx]?.freq || 0;
          setActiveNoteFreq(freq > 0 ? freq : null);
          const lIdx = getLyricIndexForBeats(lineBeats, elapsedBeats);
          setActiveLineIdx(lIdx);
          const lineStartBeat = lineBeats.slice(0, lIdx).reduce((s, b) => s + b.beats, 0);
          const progressInLine =
            (elapsedBeats - lineStartBeat) / (lineBeats[lIdx]?.beats || 6);
          const units =
            storyLang === 'zh'
              ? Array.from(currentStory.lines[lIdx]?.zh || '')
              : (currentStory.lines[lIdx]?.en || '').split(' ');
          setActiveWordIdx(
            Math.min(units.length - 1, Math.max(0, Math.floor(progressInLine * units.length)))
          );
        },
        onComplete: () => {
          setIsReading(false);
          setActiveLineIdx(-1);
          setActiveWordIdx(-1);
          setActiveNoteFreq(null);
          onAwardStars(2);
        },
      });
      return;
    }

    // Teacher Read-Along: clear storytelling / reading with native EN & ZH voices
    const speechRate = tempoSlow ? 0.86 : 1;
    for (let lIdx = 0; lIdx < currentStory.lines.length; lIdx++) {
      if (playbackTokenRef.current !== token) return;
      const line = currentStory.lines[lIdx];
      setActiveLineIdx(lIdx);
      setActiveWordIdx(0);

      const enUnits = line.en.split(' ').length;
      const zhUnits = Array.from(line.zh).length;
      const ok = await playBilingualLineCleanly(
        line.en,
        line.zh,
        storyLang,
        false,
        token,
        (unit, ratio) => {
          if (unit === 'en' && storyLang !== 'zh') {
            setActiveWordIdx(Math.min(enUnits - 1, Math.max(0, Math.floor(ratio * enUnits))));
          } else if (unit === 'zh' && storyLang === 'zh') {
            setActiveWordIdx(Math.min(zhUnits - 1, Math.max(0, Math.floor(ratio * zhUnits))));
          }
        },
        speechRate
      );

      if (!ok || playbackTokenRef.current !== token) {
        stopSoftBeatPulse();
        stopGentleMelodyBed();
        setIsReading(false);
        setActiveNoteFreq(null);
        return;
      }
    }

    if (playbackTokenRef.current === token) {
      stopSoftBeatPulse();
      stopGentleMelodyBed();
      setIsReading(false);
      setActiveLineIdx(-1);
      setActiveWordIdx(-1);
      setActiveNoteFreq(null);
      onAwardStars(2);
    }
  };

  const speakFocusChip = async (focusWord: string, langOverride?: 'en' | 'zh' | 'both') => {
    stopAllPlayback();
    const token = ++playbackTokenRef.current;
    setVoiceError('');
    const zhMatch = focusWord.match(/[\u4e00-\u9fff]+/g)?.join(' ') || '';
    const enRaw = focusWord.replace(/[\u4e00-\u9fff]/g, '').trim();
    const enMatch =
      enRaw && !/[a-z]/.test(enRaw) && enRaw.includes('-') && !enRaw.includes('E-I')
        ? enRaw.replace(/-/g, '')
        : enRaw.replace(/-/g, ' ');
    if (enMatch && zhMatch) {
      await playBilingualLineCleanly(enMatch, zhMatch, langOverride ?? songLang, false, token);
    } else if (zhMatch) {
      await playTtsAudio(zhMatch, { lang: 'zh', singing: false, voiceName: 'Zephyr', onError: setVoiceError });
    } else if (enMatch) {
      await playTtsAudio(enMatch, { lang: 'en', singing: false, voiceName: 'Kore', onError: setVoiceError });
    }
  };

  // Studio Listen-First Track Resolver & Full Song Preview
  const matchedStudioSong = PHONICS_SONGS.find((s) => s.title === singingTitle);
  const matchedStudioStory = STORIES_AND_FABLES.find((st) => st.title === singingTitle);
  const selectedStudioTrack = matchedStudioSong
    ? {
        title: matchedStudioSong.title,
        chineseTitle: matchedStudioSong.chineseTitle,
        bpm: matchedStudioSong.bpm,
        melody: matchedStudioSong.melody,
        lines: matchedStudioSong.lyrics.map((l) => ({
          en: l.en,
          zh: l.zh,
          pinyin: l.pinyin || '',
          beats: l.beats,
        })),
      }
    : matchedStudioStory
    ? {
        title: matchedStudioStory.title,
        chineseTitle: matchedStudioStory.chineseTitle,
        bpm: matchedStudioStory.bpm || 104,
        melody: matchedStudioStory.melody || PHONICS_SONGS[0].melody,
        lines: matchedStudioStory.lines.map((l) => ({
          en: l.en,
          zh: l.zh,
          pinyin: l.pinyin,
          beats: l.beats || 6,
        })),
      }
    : {
        title: PHONICS_SONGS[0].title,
        chineseTitle: PHONICS_SONGS[0].chineseTitle,
        bpm: PHONICS_SONGS[0].bpm,
        melody: PHONICS_SONGS[0].melody,
        lines: PHONICS_SONGS[0].lyrics.map((l) => ({
          en: l.en,
          zh: l.zh,
          pinyin: l.pinyin || '',
          beats: l.beats,
        })),
      };

  const toggleStudioFullSongPreview = async () => {
    if (studioPlayMode === 'fullSong') {
      stopAllPlayback();
      return;
    }
    stopAllPlayback();
    const token = ++playbackTokenRef.current;
    const beatBpm = Math.max(60, Math.round(selectedStudioTrack.bpm * (tempoSlow ? 0.78 : 1)));
    const speechRate = tempoSlow ? 0.86 : 1;

    setVoiceError('');
    setStudioPlayMode('fullSong');
    setStudioActiveLineIdx(0);

    const ok = await playContinuousVerseSingAlong(
      selectedStudioTrack.lines,
      0,
      studioLang,
      selectedStudioTrack.title,
      selectedStudioTrack.chineseTitle,
      token,
      speechRate,
      (lineIdx) => setStudioActiveLineIdx(lineIdx),
      selectedStudioTrack.melody,
      beatBpm
    );

    if (playbackTokenRef.current === token) {
      stopSongMelody();
      setStudioPlayMode(null);
      setStudioActiveLineIdx(-1);
      setActiveNoteFreq(null);
      if (ok) playSuccessChime();
    }
  };

  const toggleStudioMusicPreview = () => {
    if (studioPlayMode === 'musicOnly') {
      stopAllPlayback();
      return;
    }
    stopAllPlayback();
    setVoiceError('');
    setStudioPlayMode('musicOnly');
    setStudioActiveLineIdx(0);
    const playBpm = Math.max(60, Math.round(selectedStudioTrack.bpm * (tempoSlow ? 0.72 : 1)));
    const lineBeats = selectedStudioTrack.lines.map((l) => ({ beats: l.beats || 6 }));
    playTimedMelody(selectedStudioTrack.melody, playBpm, {
      loop: false,
      withBeat: false,
      withHarmony: true,
      withVocalLead: true,
      volume: 0.145,
      onNote: (noteIdx, elapsedBeats) => {
        const freq = selectedStudioTrack.melody[noteIdx]?.freq || 0;
        setActiveNoteFreq(freq > 0 ? freq : null);
        setStudioActiveLineIdx(getLyricIndexForBeats(lineBeats, elapsedBeats));
      },
      onComplete: () => {
        setStudioPlayMode(null);
        setStudioActiveLineIdx(-1);
        setActiveNoteFreq(null);
      },
    });
  };

  // Record Child Singing Functions
  const startSingingRecording = async () => {
    stopAllPlayback();
    setMicError('');
    setSingSavedNotice('');
    setRecordedBlob(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const drawWave = () => {
        const canvas = waveCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        analyser.getByteFrequencyData(dataArray);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#FDF9F0';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const barW = canvas.width / dataArray.length;
        dataArray.forEach((val, i) => {
          const barH = Math.max(4, (val / 255) * (canvas.height - 10));
          ctx.fillStyle = val > 85 ? '#E07A5F' : '#3D7A5A';
          ctx.fillRect(i * barW + 2, canvas.height - barH - 4, Math.max(3, barW - 3), barH);
        });
        rafRef.current = requestAnimationFrame(drawWave);
      };
      drawWave();

      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        setRecordedBlob(blob);
        stream.getTracks().forEach((t) => t.stop());
        cancelAnimationFrame(rafRef.current);
        audioCtx.close().catch(() => {});
      };

      recorderRef.current = recorder;
      recorder.start();
      playPopSound();
      setIsRecordingSong(true);
    } catch {
      setMicError('Microphone permission is needed to record singing.');
    }
  };

  const stopSingingRecording = () => {
    setIsRecordingSong(false);
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const saveSingingToKeepsake = async () => {
    if (!recordedBlob) return;
    const item: VoiceRecordingItem = {
      id: `sing-${Date.now()}`,
      childId: activeChild.id,
      wordLabel: `Singing: ${singingTitle}`,
      spokenTranscript: `${activeChild.name} sang along!`,
      kind: 'singing',
      createdAt: Date.now(),
      audioBlob: recordedBlob,
    };
    await mediaDb.saveVoice(item);
    setRecordedBlob(null);
    setSingSavedNotice(`Saved ${activeChild.name}’s singing! Parents can replay it in Parent Insights.`);
    playSuccessChime();
    onAwardStars(2);
    refreshSavedSongs();
  };

  const playBlob = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.onended = () => URL.revokeObjectURL(url);
    audio.play().catch(() => {});
  };

  return (
    <section className="space-y-6">
      {/* Phonics Songs Section */}
      <div className="bg-white border border-[#E8DFD1] rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-xl font-semibold text-[#2B241D] flex items-center gap-2">
              <Music className="w-5 h-5 text-[#E07A5F]" />
              Sing-Along Songs · English & 中文 Versions
            </h2>
            <p className="text-xs text-[#6E6155] mt-0.5">
              Every song includes both English and Mandarin Chinese versions — pick EN, 中文, or Both and sing with Karaoke or Teacher!
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Age Tier Tabs */}
            <div className="flex items-center gap-1 bg-[#F7F1E5] p-1 rounded-xl">
              {(['1-2', '3-4', '5-6'] as AgeTierId[]).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => {
                    stopAllPlayback();
                    setSelectedTier(tier);
                  }}
                  className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedTier === tier ? 'bg-white text-[#2B241D] shadow-sm' : 'text-[#6E6155]'
                  }`}
                >
                  Ages {tier}
                </button>
              ))}
            </div>

            {/* Song Version Switcher */}
            <div className="flex items-center gap-1 bg-[#F7F1E5] p-1 rounded-xl">
              {(
                [
                  { id: 'en', label: 'English' },
                  { id: 'zh', label: '中文版' },
                  { id: 'both', label: 'English + 中文' },
                ] as const
              ).map((langOpt) => (
                <button
                  key={langOpt.id}
                  type="button"
                  onClick={() => {
                    stopAllPlayback();
                    setSongLang(langOpt.id);
                    setPerSongLang({});
                  }}
                  className={`px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer ${
                    songLang === langOpt.id
                      ? 'bg-[#2B241D] text-white'
                      : 'text-[#5C5045]'
                  }`}
                >
                  {langOpt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setTempoSlow((v) => !v)}
              className={`px-3 py-2 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                tempoSlow
                  ? 'bg-[#EAF4EE] border-[#3D7A5A] text-[#2B5B41]'
                  : 'bg-[#FDF9F0] border-[#DDD1BE] text-[#5C5045]'
              }`}
            >
              {tempoSlow ? 'Tempo: Slow' : 'Tempo: Normal'}
            </button>

            <button
              type="button"
              onClick={() => setAudioOnlyMode(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl border border-[#2B241D] bg-[#2B241D] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Moon className="w-3.5 h-3.5 text-[#F3D7A8]" />
              护眼听歌模式
            </button>

            <button
              type="button"
              onClick={() => setShowYoutubePlaylist((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl border text-xs font-semibold cursor-pointer ${
                showYoutubePlaylist
                  ? 'bg-[#2B241D] text-white border-[#2B241D]'
                  : 'bg-[#FDF9F0] text-[#2B241D] border-[#DDD1BE]'
              }`}
            >
              <Youtube className="w-4 h-4 text-[#DC2626]" />
              {showYoutubePlaylist ? 'Hide YouTube' : 'YouTube Playlist'}
            </button>
          </div>
        </div>

        {/* Interactive 2D Xylophone Canvas synced with songs */}
        <div className="mb-4 bg-[#FDF9F0] border border-[#E8DFD1] rounded-2xl p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#5C5045]">
              Interactive 2D Xylophone · Tap or slide across bars (lights up with songs!)
            </p>
            <span className="text-[11px] text-[#7A6D61]">
              {activeNoteFreq ? 'Playing melody notes live' : 'Tap any colorful bar'}
            </span>
          </div>
          <XylophoneCanvas activeFreq={activeNoteFreq} />
        </div>

        {voiceError && (
          <p className="mb-3 text-xs text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-3 py-2">
            {voiceError}
          </p>
        )}

        {/* Embedded Family YouTube Playlist */}
        {showYoutubePlaylist && (
          <div className="mb-5 bg-[#FDF9F0] border border-[#E8DFD1] rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-[#2B241D]">
                Family YouTube Songs Playlist
              </p>
              <span className="text-xs text-[#6E6155]">Plays within daily screen-time limit</span>
            </div>
            <div className="w-full aspect-video max-h-[360px] rounded-xl overflow-hidden border border-[#E8DFD1] bg-black">
              <iframe
                title="Curated Preschool Phonics YouTube Playlist"
                src="https://www.youtube-nocookie.com/embed/videoseries?list=PLWUeqZvLnrypC3gLQeo3uZiSdKoDwr4Nc"
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        )}

        <div className="space-y-4">
          {songs.map((song) => {
            const isKaraoke = playingSongId === song.id && songPlayMode === 'karaoke';
            const isTeacher = playingSongId === song.id && songPlayMode === 'teacher';
            const isListenFull = playingSongId === song.id && songPlayMode === 'listenFull';
            const isActiveSong = isKaraoke || isTeacher || isListenFull;
            const effectiveLang = perSongLang[song.id] ?? songLang;

            const selectSongTeacherTab = (nextLang: 'en' | 'zh' | 'both') => {
              setPerSongLang((prev) => ({ ...prev, [song.id]: nextLang }));
              if (isTeacher || isListenFull) {
                startTeacherSongFromLine(song, Math.max(0, activeLyricIdx), nextLang, isListenFull);
              }
            };

            return (
              <div key={song.id} className="bg-[#FDF9F0] border border-[#E8DFD1] rounded-2xl p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-semibold text-[#2B241D]">
                      {song.title} · <span className="text-[#3D7A5A]">{song.chineseTitle}</span>
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      <span className="text-xs text-[#6E6155]">Tap key words:</span>
                      {song.focusWords.map((fw) => (
                        <button
                          key={fw}
                          type="button"
                          onClick={() => speakFocusChip(fw, effectiveLang)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#E5D9C5] hover:border-[#3D7A5A] text-xs font-medium text-[#2B241D] cursor-pointer"
                        >
                          <Volume2 className="w-3 h-3 text-[#3D7A5A]" />
                          {fw}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Per-song EN / Chinese Teacher Sing-Along Toggle Tabs */}
                    <div
                      role="tablist"
                      aria-label={`Teacher sing-along language for ${song.title}`}
                      className="flex items-center gap-1 bg-white border border-[#E5D9C5] p-1 rounded-xl"
                    >
                      {(
                        [
                          { id: 'en', label: 'English Teacher' },
                          { id: 'zh', label: '中文老师' },
                          { id: 'both', label: 'English + 中文' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={effectiveLang === tab.id}
                          onClick={() => selectSongTeacherTab(tab.id)}
                          className={`px-2.5 py-1.5 min-h-[32px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            effectiveLang === tab.id
                              ? tab.id === 'zh'
                                ? 'bg-[#C9654B] text-white'
                                : 'bg-[#3D7A5A] text-white'
                              : 'text-[#5C5045] hover:bg-[#F7F1E5]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleSongFullPreview(song)}
                      title="Listen to the uninterrupted full song before singing"
                      className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isListenFull
                          ? 'bg-[#2B241D] border-[#2B241D] text-white'
                          : 'bg-white border-[#D6C5AD] hover:border-[#3D7A5A] text-[#2B241D]'
                      }`}
                    >
                      {isListenFull && voiceLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : isListenFull ? (
                        <Square className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Headphones className="w-4 h-4 text-[#3D7A5A]" />
                      )}
                      {isListenFull ? 'Stop Full Song' : 'Listen Full Song'}
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleSongKaraoke(song)}
                      className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isKaraoke
                          ? 'bg-[#2B241D] text-white'
                          : 'bg-[#E07A5F] hover:bg-[#C9654B] text-white'
                      }`}
                    >
                      {isKaraoke ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
                      {isKaraoke ? 'Stop Music' : 'Sing Karaoke Music'}
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleSongTeacherGuide(song)}
                      className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isTeacher
                          ? 'bg-[#2B241D] text-white'
                          : effectiveLang === 'zh'
                          ? 'bg-[#C9654B] hover:bg-[#B25239] text-white'
                          : 'bg-[#3D7A5A] hover:bg-[#316348] text-white'
                      }`}
                    >
                      {isTeacher && voiceLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                      {isTeacher
                        ? 'Stop Teacher'
                        : effectiveLang === 'zh'
                        ? 'Chinese Teacher Sing-Along'
                        : effectiveLang === 'en'
                        ? 'English Teacher Sing-Along'
                        : 'Teacher Sing-Along (English / 中文)'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setTeacherEchoMode((v) => !v)}
                      title="Toggle Call & Response pauses after each line so kids can echo back"
                      className={`inline-flex items-center gap-1.5 px-3 py-2.5 min-h-[42px] rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                        teacherEchoMode
                          ? 'bg-[#EAF4EE] border-[#3D7A5A] text-[#2B5B41]'
                          : 'bg-white border-[#DDD1BE] text-[#6E6155]'
                      }`}
                    >
                      <Mic className="w-3.5 h-3.5" />
                      {teacherEchoMode ? 'Echo Turn: ON' : 'Echo Turn: OFF'}
                    </button>
                  </div>
                </div>

                {/* Interactive Call & Response Cue Bar during Teacher Sing-Along */}
                {isTeacher && (
                  <div
                    className={`mt-3 rounded-xl px-4 py-3 border flex flex-wrap items-center justify-between gap-3 ${
                      teacherPhase === 'yourTurn'
                        ? 'bg-[#FFF4E5] border-[#F59E0B] text-[#9A3412]'
                        : 'bg-[#F4FAF6] border-[#B7DBC5] text-[#2B5B41]'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <p className="text-xs font-bold flex items-center gap-2">
                        <Sparkles className="w-4 h-4 shrink-0" />
                        {teacherPhase === 'yourTurn'
                          ? `Your Turn, ${activeChild.name}! Sing along while the music plays...`
                          : voiceLoading
                          ? 'Teacher is tuning up the next line...'
                          : 'Teacher is singing with the melody — listen & tap any line to practice!'}
                      </p>
                      <p className="text-[11px] font-medium opacity-90">
                        {getClassroomActionCue(song.title, Math.max(0, activeLyricIdx), effectiveLang)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          playTambourineTap();
                          setActiveBeatPulse((b) => b + 1);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#FFFBEB] border border-[#F2D18A] text-xs font-semibold text-[#92400E] hover:bg-[#FEF3C7] cursor-pointer"
                      >
                        👏 Clap Beat!
                      </button>
                      <button
                        type="button"
                        onClick={handleTeacherRepeatCurrentLine}
                        className="px-3 py-1.5 rounded-lg bg-white border border-[#DDD1BE] text-xs font-semibold text-[#2B241D] cursor-pointer"
                      >
                        Repeat Line
                      </button>
                      {teacherPhase === 'yourTurn' && (
                        <button
                          type="button"
                          onClick={handleAdvanceEchoTurn}
                          className="px-3.5 py-1.5 rounded-lg bg-[#E07A5F] text-white text-xs font-bold cursor-pointer"
                        >
                          I Sang It! Next →
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Live Beat Pulse Bar */}
                <div className="flex items-center gap-1.5 my-3">
                  {[0, 1, 2, 3, 4, 5, 6, 7].map((beatIdx) => (
                    <div
                      key={beatIdx}
                      className={`h-2 flex-1 rounded-full transition-colors ${
                        isActiveSong && activeBeatPulse % 8 === beatIdx ? 'bg-[#E07A5F]' : 'bg-[#E5D9C5]'
                      }`}
                    />
                  ))}
                </div>

                {/* Synchronized Bilingual Sing-Along Lyric Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
                  {song.lyrics.map((line, i) => {
                    const isActive = isActiveSong && activeLyricIdx === i;
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          if (isTeacher) {
                            startTeacherSongFromLine(song, i);
                          } else {
                            speakSingleLineWarmly(
                              line.en,
                              line.zh,
                              effectiveLang,
                              song.title,
                              song.chineseTitle,
                              getExactLineMelody(song.melody, song.lyrics, i),
                              Math.max(60, Math.round(song.bpm * (tempoSlow ? 0.78 : 1)))
                            );
                          }
                        }}
                        className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                          isActive
                            ? 'bg-[#FFF7E0] border-[#E07A5F] ring-2 ring-[#E07A5F]/25 scale-[1.01]'
                            : 'bg-white border-[#EAE1D2] hover:border-[#3D7A5A]'
                        }`}
                      >
                        {effectiveLang !== 'zh' && (
                          <p className="text-sm font-semibold text-[#2B241D]">{line.en}</p>
                        )}
                        {effectiveLang !== 'en' && (
                          <>
                            <p className={`text-sm font-semibold text-[#3D7A5A] ${effectiveLang === 'both' ? 'mt-1' : ''}`}>
                              {line.zh}
                            </p>
                            {line.pinyin && (
                              <p className="text-[11px] text-[#7A6D61] mt-0.5">{line.pinyin}</p>
                            )}
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Record Child Singing Studio */}
        <div className="mt-5 bg-[#FAF4E8] border border-[#E8DFD1] rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-[#2B241D] flex items-center gap-2">
                <Mic className="w-4 h-4 text-[#E07A5F]" />
                Record {activeChild.name} Singing!
              </h3>
              <p className="text-xs text-[#6E6155] mt-0.5">
                Step 1: Listen to the full song first with live lyrics · Step 2: Record {activeChild.name} singing along!
              </p>
            </div>

            <select
              value={selectedStudioTrack.title}
              onChange={(e) => {
                if (studioPlayMode) stopAllPlayback();
                setSingingTitle(e.target.value);
              }}
              className="px-3 py-2 rounded-xl border border-[#DDD1BE] bg-white text-xs font-semibold text-[#2B241D]"
            >
              {PHONICS_SONGS.map((s) => (
                <option key={s.id} value={s.title}>
                  {s.title} · {s.chineseTitle}
                </option>
              ))}
              {STORIES_AND_FABLES.map((st) => (
                <option key={st.id} value={st.title}>
                  {st.title} · {st.chineseTitle}
                </option>
              ))}
            </select>
          </div>

          {/* Step 1: Listen Full Version Before Singing */}
          <div className="bg-white border border-[#E5D9C5] rounded-xl p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[#2B241D]">
                  1. Listen First:
                </span>
                <div className="flex items-center gap-1 bg-[#F7F1E5] p-1 rounded-lg">
                  {(
                    [
                      { id: 'en', label: 'English' },
                      { id: 'zh', label: '中文' },
                      { id: 'both', label: 'English + 中文' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        if (studioPlayMode) stopAllPlayback();
                        setStudioLang(opt.id);
                      }}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                        studioLang === opt.id
                          ? 'bg-[#2B241D] text-white'
                          : 'text-[#5C5045]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={toggleStudioFullSongPreview}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    studioPlayMode === 'fullSong'
                      ? 'bg-[#2B241D] text-white'
                      : 'bg-[#3D7A5A] hover:bg-[#316348] text-white'
                  }`}
                >
                  {studioPlayMode === 'fullSong' && voiceLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : studioPlayMode === 'fullSong' ? (
                    <Square className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Headphones className="w-3.5 h-3.5" />
                  )}
                  {studioPlayMode === 'fullSong' ? 'Stop Full Song' : 'Listen Full Song First'}
                </button>

                <button
                  type="button"
                  onClick={toggleStudioMusicPreview}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[38px] rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    studioPlayMode === 'musicOnly'
                      ? 'bg-[#2B241D] border-[#2B241D] text-white'
                      : 'bg-[#FDF9F0] border-[#DDD1BE] hover:border-[#E07A5F] text-[#2B241D]'
                  }`}
                >
                  {studioPlayMode === 'musicOnly' ? (
                    <Square className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Music className="w-3.5 h-3.5 text-[#E07A5F]" />
                  )}
                  {studioPlayMode === 'musicOnly' ? 'Stop Music' : 'Full Music Only'}
                </button>
              </div>
            </div>

            {voiceError && (
              <p className="text-xs text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-3 py-2">
                {voiceError}
              </p>
            )}

            {/* Synchronized Full Song Lyrics for Listening & Reading While Recording */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
              {selectedStudioTrack.lines.map((line, idx) => {
                const isActive = studioPlayMode !== null && studioActiveLineIdx === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      speakSingleLineWarmly(
                        line.en,
                        line.zh,
                        studioLang,
                        selectedStudioTrack.title,
                        selectedStudioTrack.chineseTitle,
                        getExactLineMelody(selectedStudioTrack.melody, selectedStudioTrack.lines, idx),
                        Math.max(60, Math.round(selectedStudioTrack.bpm * (tempoSlow ? 0.78 : 1)))
                      )
                    }
                    className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#FFF7E0] border-[#E07A5F] ring-2 ring-[#E07A5F]/20'
                        : 'bg-[#FDF9F0] border-[#EAE1D2] hover:border-[#3D7A5A]'
                    }`}
                  >
                    {studioLang !== 'zh' && (
                      <p className="text-xs font-semibold text-[#2B241D]">{line.en}</p>
                    )}
                    {studioLang !== 'en' && (
                      <>
                        <p className={`text-xs font-semibold text-[#3D7A5A] ${studioLang === 'both' ? 'mt-0.5' : ''}`}>
                          {line.zh}
                        </p>
                        {line.pinyin && (
                          <p className="text-[10px] text-[#7A6D61] mt-0.5">{line.pinyin}</p>
                        )}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div className="md:col-span-6">
              <canvas
                ref={waveCanvasRef}
                width={380}
                height={56}
                className="w-full h-14 rounded-xl border border-[#E8DFD1] bg-[#FDF9F0]"
              />
            </div>

            <div className="md:col-span-6 flex flex-wrap items-center gap-2.5">
              {!isRecordingSong ? (
                <button
                  type="button"
                  onClick={startSingingRecording}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#E07A5F] hover:bg-[#C9654B] text-white text-xs font-semibold cursor-pointer"
                >
                  <Mic className="w-4 h-4" />
                  2. Record Singing
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopSingingRecording}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer"
                >
                  <Square className="w-4 h-4 fill-current" />
                  Stop Recording
                </button>
              )}

              {recordedBlob && (
                <>
                  <button
                    type="button"
                    onClick={() => playBlob(recordedBlob)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-xl bg-white border border-[#DDD1BE] text-xs font-semibold text-[#2B241D] cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current text-[#3D7A5A]" />
                    Listen
                  </button>
                  <button
                    type="button"
                    onClick={saveSingingToKeepsake}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#3D7A5A] hover:bg-[#316348] text-white text-xs font-semibold cursor-pointer"
                  >
                    Save Keepsake (+2 Stars)
                  </button>
                </>
              )}
            </div>
          </div>

          {micError && <p className="text-xs text-[#B91C1C]">{micError}</p>}
          {singSavedNotice && <p className="text-xs font-semibold text-[#3D7A5A]">{singSavedNotice}</p>}

          {savedSongs.length > 0 && (
            <div className="pt-2 border-t border-[#E8DFD1] space-y-2">
              <p className="text-xs font-semibold text-[#5C5045]">
                {activeChild.name}’s Saved Singing Clips ({savedSongs.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {savedSongs.slice(0, 4).map((clip) => (
                  <div
                    key={clip.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-[#E8DFD1]"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#2B241D] truncate">{clip.wordLabel}</p>
                      <p className="text-[11px] text-[#7A6D61]">
                        {new Date(clip.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => playBlob(clip.audioBlob)}
                        className="p-2 rounded-lg bg-[#3D7A5A] text-white cursor-pointer"
                        aria-label="Play singing recording"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await mediaDb.deleteVoice(clip.id);
                          refreshSavedSongs();
                        }}
                        className="p-2 rounded-lg text-[#7A6D61] hover:text-[#B91C1C] cursor-pointer"
                        aria-label="Delete singing recording"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Age-Segmented Bilingual Nursery Rhymes & Fables */}
      <div className="bg-white border border-[#E8DFD1] rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-xl font-semibold text-[#2B241D] flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#3D7A5A]" />
              Nursery Rhymes & Fables · By Age Level (English & 中文)
            </h2>
            <p className="text-xs text-[#6E6155] mt-0.5">
              Choose an age level for tailored rhymes & fables. Switch between English, 中文, or English + 中文 for English & Mandarin Teacher Sing-Along or Story Read-Along!
            </p>
          </div>

          <div className="flex items-center gap-1 bg-[#F7F1E5] p-1 rounded-xl">
            {(['1-2', '3-4', '5-6'] as AgeTierId[]).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => {
                  stopAllPlayback();
                  setStoryTier(tier);
                  const first = STORIES_AND_FABLES.find((s) => s.ageTier === tier);
                  if (first) {
                    setSelectedStoryId(first.id);
                    setRhymeMode(first.kind === 'rhyme' ? 'singAlong' : 'teacher');
                  }
                }}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  storyTier === tier ? 'bg-white text-[#2B241D] shadow-sm' : 'text-[#6E6155]'
                }`}
              >
                Ages {tier}
              </button>
            ))}
          </div>
        </div>

        {/* Age-Level Story Selector Chips */}
        <div className="flex flex-wrap items-center gap-2 mb-4">
          {storiesForTier.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => {
                stopAllPlayback();
                setSelectedStoryId(st.id);
                setRhymeMode((prev) =>
                  st.kind === 'rhyme' ? (prev === 'teacher' ? 'singAlong' : prev) : 'teacher'
                );
                setSingingTitle(st.title);
              }}
              className={`px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                currentStory.id === st.id
                  ? 'bg-[#2B241D] text-white border-[#2B241D]'
                  : 'bg-[#F7F1E5] text-[#5C5045] border-[#E5D9C5]'
              }`}
            >
              {st.kind === 'fable' ? '📖 ' : '🎵 '}
              {st.title} · {st.chineseTitle}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between bg-[#FDF9F0] border border-[#E8DFD1] rounded-2xl p-4">
            {currentStory.imagePath ? (
              <img
                src={currentStory.imagePath}
                alt={currentStory.title}
                referrerPolicy="no-referrer"
                className="w-full h-56 object-cover rounded-xl border border-[#E8DFD1]"
              />
            ) : (
              <div className="w-full h-56 rounded-xl bg-gradient-to-br from-[#FBF2E1] to-[#E8F1E9] border border-[#E8DFD1] flex flex-col items-center justify-center p-4 text-center">
                <span className="text-5xl mb-2">
                  {currentStory.kind === 'fable'
                    ? '🦊'
                    : currentStory.id.includes('duck')
                    ? '🦆'
                    : currentStory.id.includes('twinkle')
                    ? '🌟'
                    : currentStory.id.includes('bunny')
                    ? '🐰'
                    : currentStory.id.includes('jasmine')
                    ? '🌼'
                    : '🐑'}
                </span>
                <p className="text-base font-semibold text-[#2B241D]">{currentStory.title}</p>
                <p className="text-sm text-[#3D7A5A] mt-0.5">{currentStory.chineseTitle}</p>
                <p className="text-[11px] text-[#7A6D61] mt-1">
                  Ages {currentStory.ageTier} · {currentStory.kind === 'fable' ? 'Moral Fable' : 'Nursery Rhyme'}
                </p>
              </div>
            )}

            <div className="mt-4">
              <p className="text-xs font-medium text-[#7A6D61]">Story Lesson · 寓意</p>
              <p className="text-sm font-medium text-[#2B241D] mt-0.5">{currentStory.moral}</p>
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col justify-between bg-[#FDF9F0] border border-[#E8DFD1] rounded-2xl p-5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-[#E8DFD1]">
                    <button
                      type="button"
                      onClick={() => {
                        stopAllPlayback();
                        setRhymeMode('karaoke');
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        rhymeMode === 'karaoke' ? 'bg-[#E07A5F] text-white' : 'text-[#5C5045]'
                      }`}
                    >
                      Interactive Music
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopAllPlayback();
                        setRhymeMode('singAlong');
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        rhymeMode === 'singAlong' ? 'bg-[#C9654B] text-white' : 'text-[#5C5045]'
                      }`}
                    >
                      Teacher Sing-Along
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopAllPlayback();
                        setRhymeMode('teacher');
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        rhymeMode === 'teacher' ? 'bg-[#3D7A5A] text-white' : 'text-[#5C5045]'
                      }`}
                    >
                      Teacher Read
                    </button>
                  </div>

                  <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-[#E8DFD1]">
                    {(
                      [
                        { id: 'en', label: 'English' },
                        { id: 'zh', label: '中文' },
                        { id: 'both', label: 'English + 中文' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          stopAllPlayback();
                          setStoryLang(opt.id);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          storyLang === opt.id ? 'bg-[#2B241D] text-white' : 'text-[#5C5045]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {rhymeMode === 'singAlong' && (
                    <button
                      type="button"
                      onClick={() => setRhymeEchoMode((v) => !v)}
                      title="Toggle line-by-line echo pauses so children can sing back"
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                        rhymeEchoMode
                          ? 'bg-[#EAF4EE] border-[#3D7A5A] text-[#2B5B41]'
                          : 'bg-white border-[#DDD1BE] text-[#6E6155]'
                      }`}
                    >
                      <Mic className="w-3.5 h-3.5" />
                      {rhymeEchoMode ? 'Echo Turn: ON' : 'Echo Turn: OFF'}
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {currentStory.kind === 'rhyme' && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isReading && rhymeListenFull) {
                          stopAllPlayback();
                        } else {
                          startRhymeSingAlongFromLine(currentStory, 0, undefined, true);
                        }
                      }}
                      title="Listen to the complete uninterrupted song version first"
                      className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isReading && rhymeListenFull
                          ? 'bg-[#2B241D] border-[#2B241D] text-white'
                          : 'bg-white border-[#D6C5AD] hover:border-[#3D7A5A] text-[#2B241D]'
                      }`}
                    >
                      {isReading && rhymeListenFull && voiceLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : isReading && rhymeListenFull ? (
                        <Square className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Headphones className="w-4 h-4 text-[#3D7A5A]" />
                      )}
                      {isReading && rhymeListenFull ? 'Stop Full Song' : 'Listen Full Song'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleToggleStoryPlayback}
                    className={`inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      rhymeMode === 'singAlong'
                        ? 'bg-[#C9654B] hover:bg-[#B25239]'
                        : 'bg-[#3D7A5A] hover:bg-[#316348]'
                    }`}
                  >
                    {isReading && !rhymeListenFull && (rhymeMode === 'teacher' || rhymeMode === 'singAlong') && voiceLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                    {isReading && !rhymeListenFull
                      ? 'Stop'
                      : rhymeMode === 'karaoke'
                      ? 'Play Music Track'
                      : rhymeMode === 'singAlong'
                      ? storyLang === 'en'
                        ? 'Start English Sing-Along'
                        : storyLang === 'zh'
                        ? 'Start 中文 Sing-Along'
                        : 'Start English + 中文 Sing-Along'
                      : `Teacher Read (${storyLang === 'zh' ? '中文' : storyLang === 'en' ? 'English' : 'English + 中文'})`}
                  </button>
                </div>
              </div>

              {voiceError && (
                <p className="mb-4 text-xs text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-3 py-2">
                  {voiceError}
                </p>
              )}

              {/* Interactive English / 中文 Teacher Sing-Along Control Bar */}
              {rhymeMode === 'singAlong' && (
                <div
                  className={`mb-4 rounded-xl px-4 py-3 border flex flex-wrap items-center justify-between gap-3 ${
                    rhymeSingPhase === 'yourTurn'
                      ? 'bg-[#FFF4E5] border-[#F59E0B] text-[#9A3412]'
                      : rhymeSingPhase === 'slowPinyin'
                      ? 'bg-[#EEF6FF] border-[#60A5FA] text-[#1E40AF]'
                      : 'bg-[#F4FAF6] border-[#B7DBC5] text-[#2B5B41]'
                  }`}
                >
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold flex items-center gap-2">
                      <Sparkles className="w-4 h-4 shrink-0" />
                      {!isReading
                        ? storyLang === 'en'
                          ? 'English Teacher Sing-Along · Tap "Start English Sing-Along" to sing together, or tap any word below!'
                          : storyLang === 'zh'
                          ? '中文老师领唱 · Tap "Start 中文 Sing-Along" to sing in Mandarin, or tap any character tile below!'
                          : 'English + 中文 Sing-Along · Teacher leads English & Mandarin verses with echo turns! Tap any word to practice.'
                        : rhymeSingPhase === 'yourTurn'
                        ? `Your Turn, ${activeChild.name}! Sing along while the music plays...`
                        : rhymeSingPhase === 'slowPinyin'
                        ? storyLang === 'en'
                          ? 'Slow Phonics · Listening closely to each English word...'
                          : '慢速拼读 · Listening closely to every Chinese tone and Pinyin syllable...'
                        : voiceLoading
                        ? 'Teacher is tuning up the singing voice...'
                        : storyLang === 'en'
                        ? 'English Teacher Singing · Listen & sing along with gentle melody!'
                        : '中文老师演唱中 · Listen & sing along with gentle melody!'}
                    </p>
                    {isReading && activeLineIdx >= 0 && (
                      <p className="text-[11px] font-medium opacity-90">
                        {getClassroomActionCue(currentStory.title, activeLineIdx, storyLang)}
                      </p>
                    )}
                  </div>

                  {isReading && activeLineIdx >= 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          playTambourineTap();
                          setActiveBeatPulse((b) => b + 1);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#FFFBEB] border border-[#F2D18A] text-xs font-semibold text-[#92400E] hover:bg-[#FEF3C7] cursor-pointer"
                      >
                        👏 Clap Beat!
                      </button>
                      <button
                        type="button"
                        onClick={handleRhymeSlowPractice}
                        disabled={voiceLoading && rhymeSingPhase === 'slowPinyin'}
                        className="px-3 py-1.5 rounded-lg bg-white border border-[#93C5FD] text-xs font-semibold text-[#1D4ED8] hover:bg-[#EFF6FF] cursor-pointer disabled:opacity-60"
                      >
                        {storyLang === 'en' ? 'Slow Phonics' : storyLang === 'zh' ? '慢速拼读 · Slow Pinyin' : 'Slow Phonics / 慢速拼读'}
                      </button>
                      <button
                        type="button"
                        onClick={handleRhymeRepeatLine}
                        className="px-3 py-1.5 rounded-lg bg-white border border-[#DDD1BE] text-xs font-semibold text-[#2B241D] hover:bg-[#FAF4E8] cursor-pointer"
                      >
                        Repeat Line
                      </button>
                      {(rhymeSingPhase === 'yourTurn' || rhymeSingPhase === 'slowPinyin') && (
                        <button
                          type="button"
                          onClick={handleRhymeAdvanceTurn}
                          className="px-3.5 py-1.5 rounded-lg bg-[#E07A5F] hover:bg-[#C9654B] text-white text-xs font-bold cursor-pointer"
                        >
                          I Sang It! Next →
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-3.5">
                {currentStory.lines.map((line, lIdx) => {
                  const isLineActive = activeLineIdx === lIdx;
                  const enWords = line.en.split(' ');
                  const zhChars = Array.from(line.zh);
                  const zhPinyinPairs = getZhPinyinPairs(line.zh, line.pinyin);
                  return (
                    <div
                      key={lIdx}
                      onClick={() => {
                        if (rhymeMode === 'singAlong') {
                          startRhymeSingAlongFromLine(currentStory, lIdx);
                        } else {
                          speakSingleLineWarmly(
                            line.en,
                            line.zh,
                            storyLang,
                            currentStory.title,
                            currentStory.chineseTitle,
                            currentStory.kind === 'rhyme'
                              ? getExactLineMelody(
                                  currentStory.melody || PHONICS_SONGS[0].melody,
                                  currentStory.lines,
                                  lIdx
                                )
                              : undefined,
                            Math.max(60, Math.round((currentStory.bpm || 104) * (tempoSlow ? 0.78 : 1)))
                          );
                        }
                      }}
                      className={`p-3 rounded-xl border transition-colors cursor-pointer ${
                        isLineActive
                          ? 'bg-white border-[#3D7A5A] ring-2 ring-[#3D7A5A]/20'
                          : 'bg-white/60 border-[#EAE1D2] hover:bg-white'
                      }`}
                    >
                      {storyLang !== 'zh' && (
                        <div className="text-base sm:text-lg font-medium leading-relaxed text-[#2B241D] flex flex-wrap items-center gap-y-1">
                          {enWords.map((word, wIdx) => {
                            const highlight =
                              isLineActive && activeWordIdx === wIdx;
                            if (rhymeMode === 'singAlong') {
                              return (
                                <button
                                  key={wIdx}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    speakSingleEnWord(word);
                                  }}
                                  title={`Tap to hear "${word}" slowly`}
                                  className={`inline-block mr-1 px-1.5 py-0.5 rounded-md transition-colors cursor-pointer ${
                                    highlight
                                      ? 'bg-[#FDE68A] text-[#2B241D] font-bold'
                                      : 'hover:bg-[#FFF3CD]'
                                  }`}
                                >
                                  {word}
                                </button>
                              );
                            }
                            return (
                              <span
                                key={wIdx}
                                className={`inline-block mr-1.5 px-1 rounded transition-colors ${
                                  highlight ? 'bg-[#FDE68A] text-[#2B241D] font-bold' : ''
                                }`}
                              >
                                {word}
                              </span>
                            );
                          })}
                        </div>
                      )}
                      {storyLang !== 'en' && (
                        rhymeMode === 'singAlong' ? (
                          <div className={storyLang === 'both' ? 'mt-2' : ''}>
                            <div className="flex flex-wrap items-end gap-1.5">
                              {zhPinyinPairs.map((pair, pIdx) => {
                                const highlight =
                                  isLineActive && activeWordIdx === pIdx;
                                return (
                                  <button
                                    key={pIdx}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      speakSingleZhChar(pair.char);
                                    }}
                                    title={`Tap to hear "${pair.char}" (${pair.pinyin})`}
                                    className={`flex flex-col items-center px-2 py-1 min-w-[38px] rounded-lg border transition-colors cursor-pointer ${
                                      highlight
                                        ? 'bg-[#FFF3CD] border-[#E07A5F] text-[#2B241D]'
                                        : 'bg-[#FDF9F0] border-[#E5D9C5] hover:border-[#3D7A5A] hover:bg-white'
                                    }`}
                                  >
                                    <span className="text-[11px] font-medium text-[#7A6D61] leading-none mb-1">
                                      {pair.pinyin || '·'}
                                    </span>
                                    <span className="text-base font-bold text-[#2B5B41] leading-none">
                                      {pair.char}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          <p className={`text-sm text-[#3D7A5A] ${storyLang === 'both' ? 'mt-1' : 'text-base font-medium'}`}>
                            {zhChars.map((ch, cIdx) => {
                              const highlight =
                                isLineActive && storyLang === 'zh' && activeWordIdx === cIdx;
                              return (
                                <span
                                  key={cIdx}
                                  className={`inline-block px-0.5 rounded ${
                                    highlight ? 'bg-[#FECACA] text-[#2B241D] font-bold' : ''
                                  }`}
                                >
                                  {ch}
                                </span>
                              );
                            })}
                            <span className="text-xs text-[#7A6D61] ml-2">({line.pinyin})</span>
                          </p>
                        )
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Audio-Only Screen-Down Mode (护眼听歌模式) for Bedtime or Car Rides */}
      {audioOnlyMode && (
        <div className="fixed inset-0 z-50 bg-[#14110E] text-[#EAE2D6] flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md w-full space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-[#241E18] border border-[#3B3228] flex items-center justify-center mx-auto">
              <Moon className="w-8 h-8 text-[#E5B84B]" />
            </div>

            <div>
              <p className="text-xs uppercase tracking-wider text-[#A89B8C] font-semibold">
                Audio-Only Screen-Down Mode · 护眼听歌模式
              </p>
              <h3 className="text-2xl font-bold text-[#F5EFE6] mt-2">
                {songs.find((s) => s.id === playingSongId)?.title || songs[0]?.title}
              </h3>
              <p className="text-sm text-[#A89B8C] mt-1">
                {songs.find((s) => s.id === playingSongId)?.chineseTitle || songs[0]?.chineseTitle}
              </p>
            </div>

            <div className="flex justify-center gap-1.5 bg-[#211C17] border border-[#3B3228] p-1 rounded-xl w-fit mx-auto">
              {(
                [
                  { id: 'en', label: 'English Teacher' },
                  { id: 'zh', label: '中文老师' },
                  { id: 'both', label: 'English + 中文' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSongLang(tab.id);
                    setPerSongLang({});
                    if (playingSongId) {
                      const cur = songs.find((s) => s.id === playingSongId);
                      if (cur) startTeacherSongFromLine(cur, Math.max(0, activeLyricIdx), tab.id);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    songLang === tab.id ? 'bg-[#3D7A5A] text-white' : 'text-[#A89B8C]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              {songs.map((s) => {
                const isThisPlaying = playingSongId === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => toggleSongTeacherGuide(s)}
                    className={`px-4 py-2.5 min-h-[42px] rounded-xl text-xs font-semibold border cursor-pointer ${
                      isThisPlaying
                        ? 'bg-[#3D7A5A] border-[#3D7A5A] text-white'
                        : 'bg-[#211C17] border-[#3B3228] text-[#D7CCC0]'
                    }`}
                  >
                    {isThisPlaying ? '■ Stop: ' : '▶ '}
                    {songLang === 'en' ? s.title.split('(')[0].trim() : s.chineseTitle}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setTempoSlow((v) => !v)}
                className="px-4 py-2.5 rounded-xl bg-[#211C17] border border-[#3B3228] text-xs font-semibold text-[#D7CCC0] cursor-pointer"
              >
                {tempoSlow ? 'Tempo: Slow (慢速)' : 'Tempo: Normal (正常)'}
              </button>
              <button
                type="button"
                onClick={() => setAudioOnlyMode(false)}
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#EAE2D6] text-[#14110E] text-xs font-bold cursor-pointer"
              >
                <Sun className="w-4 h-4" />
                Tap to Wake Screen · 轻触返回画面
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
