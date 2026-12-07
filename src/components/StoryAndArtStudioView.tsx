import React, { useEffect, useRef, useState } from 'react';
import { ArtworkItem, ChildProfile, ImaginedStoryItem, VoiceRecordingItem } from '../types';
import { playPopSound, playSuccessChime, speakText, speakTeacher } from '../utils/audio';
import { mediaDb } from '../utils/mediaDb';
import { BookHeart, Brush, Loader2, Mic, Palette, Save, Sparkles, Trash2, Undo2, Volume2 } from 'lucide-react';

interface StoryAndArtStudioViewProps {
  activeChild: ChildProfile;
  onCreated: (kind: 'art' | 'story') => void;
}

const CRAYON_COLORS = ['#2B241D', '#E07A5F', '#3D7A5A', '#D97706', '#0284C7', '#EC4899', '#8B5CF6'];
const STAMPS = ['⭐', '🌸', '🐱', '🌈', '🦋'];

const SCENE_PALETTES: Record<string, { bg: string; hill: string; accent: string }> = {
  sunny: { bg: '#FFF7E0', hill: '#D9EAD3', accent: '#F59E0B' },
  meadow: { bg: '#F2F9EF', hill: '#CDE2C5', accent: '#3D7A5A' },
  starlight: { bg: '#EEF2FF', hill: '#C7D2FE', accent: '#6366F1' },
  ocean: { bg: '#ECFEFF', hill: '#BAE6FD', accent: '#0284C7' },
};

export const StoryAndArtStudioView: React.FC<StoryAndArtStudioViewProps> = ({
  activeChild,
  onCreated,
}) => {
  // Imagination Storyteller state
  const [childIdea, setChildIdea] = useState('');
  const [storyLoading, setStoryLoading] = useState(false);
  const [storyError, setStoryError] = useState('');
  const [apiKeyNotice, setApiKeyNotice] = useState('');
  const [activeStory, setActiveStory] = useState<ImaginedStoryItem | null>(null);
  const [savedStories, setSavedStories] = useState<ImaginedStoryItem[]>([]);
  const [isListeningIdea, setIsListeningIdea] = useState(false);

  // Story narration recording state
  const [isRecordingStoryVoice, setIsRecordingStoryVoice] = useState(false);
  const [storyVoiceBlob, setStoryVoiceBlob] = useState<Blob | null>(null);
  const [storyVoiceUrl, setStoryVoiceUrl] = useState<string | null>(null);
  const [storySavedNotice, setStorySavedNotice] = useState<string>('');
  const storyVoiceStreamRef = useRef<MediaStream | null>(null);
  const storyVoiceRecorderRef = useRef<MediaRecorder | null>(null);
  const storyVoiceChunksRef = useRef<Blob[]>([]);

  // Drawing Canvas state
  const drawContainerRef = useRef<HTMLDivElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [brushColor, setBrushColor] = useState('#E07A5F');
  const [brushSize, setBrushSize] = useState(8);
  const [activeStamp, setActiveStamp] = useState<string | null>(null);
  const [artTitle, setArtTitle] = useState('');
  const [artworks, setArtworks] = useState<ArtworkItem[]>([]);
  const [strokeCount, setStrokeCount] = useState(0);
  const [artSavedNotice, setArtSavedNotice] = useState('');
  const isDrawingRef = useRef(false);
  const undoStackRef = useRef<string[]>([]);

  useEffect(() => {
    mediaDb.getStories().then((list) => {
      const filtered = list.filter((s) => s.childId === activeChild.id);
      setSavedStories(filtered);
      setActiveStory(filtered.length > 0 ? filtered[0] : null);
    });
    mediaDb.getArtworks().then((list) => {
      setArtworks(list.filter((a) => a.childId === activeChild.id));
    });
    return () => {
      if (storyVoiceUrl) URL.revokeObjectURL(storyVoiceUrl);
      storyVoiceStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [activeChild.id]);

  // Initialize blank warm-cream drawing canvas
  useEffect(() => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFDF7';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    undoStackRef.current = [canvas.toDataURL()];
  }, []);

  const dictateChildIdea = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        onresult: (e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        onresult: (e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      setStoryError('Speech input is not available on this browser — type or tap a starter idea below!');
      return;
    }
    setStoryError('');
    setIsListeningIdea(true);
    const rec = new Ctor();
    rec.lang = /[\u4e00-\u9fff]/.test(childIdea) ? 'zh-CN' : 'en-US';
    rec.onresult = (e) => {
      const said = e.results?.[0]?.[0]?.transcript || '';
      setChildIdea((prev) => (prev ? `${prev} ${said}` : said));
    };
    rec.onerror = () => setIsListeningIdea(false);
    rec.onend = () => setIsListeningIdea(false);
    rec.start();
  };

  const startRecordingStoryVoice = async () => {
    setStorySavedNotice('');
    setStoryVoiceBlob(null);
    if (storyVoiceUrl) URL.revokeObjectURL(storyVoiceUrl);
    setStoryVoiceUrl(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      storyVoiceStreamRef.current = stream;
      const rec = new MediaRecorder(stream);
      storyVoiceChunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) storyVoiceChunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const blob = new Blob(storyVoiceChunksRef.current, { type: rec.mimeType || 'audio/webm' });
        setStoryVoiceBlob(blob);
        const url = URL.createObjectURL(blob);
        setStoryVoiceUrl(url);
        stream.getTracks().forEach((t) => t.stop());
      };
      storyVoiceRecorderRef.current = rec;
      rec.start();
      setIsRecordingStoryVoice(true);
      playPopSound();
    } catch {
      setStoryError('Microphone permission is needed to record your child narrating their story.');
    }
  };

  const stopRecordingStoryVoice = () => {
    setIsRecordingStoryVoice(false);
    if (storyVoiceRecorderRef.current && storyVoiceRecorderRef.current.state !== 'inactive') {
      storyVoiceRecorderRef.current.stop();
    }
  };

  const saveStoryVoiceToKeepsake = async () => {
    if (!storyVoiceBlob || !activeStory) return;
    const item: VoiceRecordingItem = {
      id: `voice-story-${Date.now()}`,
      childId: activeChild.id,
      wordLabel: `Story: ${activeStory.title}`,
      spokenTranscript: `${activeChild.name} told the story of "${activeStory.title}"`,
      kind: 'story',
      createdAt: Date.now(),
      audioBlob: storyVoiceBlob,
    };
    await mediaDb.saveVoice(item);
    playSuccessChime();
    setStorySavedNotice(`Saved ${activeChild.name}’s story narration! Replay it in Parent Dashboard anytime.`);
    onCreated('story');
    setTimeout(() => setStorySavedNotice(''), 4500);
  };

  const generateStory = async (ideaOverride?: string) => {
    const idea = (ideaOverride ?? childIdea).trim();
    if (!idea) {
      setStoryError('Tell me what your child is imagining first!');
      return;
    }
    setStoryError('');
    setStoryLoading(true);
    try {
      const res = await fetch('/api/imagine-story', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          childIdea: idea,
          childAge: activeChild.age,
          childName: activeChild.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not illustrate story');

      const item: ImaginedStoryItem = {
        id: `story-${Date.now()}`,
        childId: activeChild.id,
        childIdea: idea,
        title: data.title,
        chineseTitle: data.chineseTitle,
        parentNote: data.parentNote,
        bilingualKeywords: data.bilingualKeywords || [],
        scenes: data.scenes || [],
        createdAt: Date.now(),
      };
      await mediaDb.saveStory(item);
      setActiveStory(item);
      setSavedStories((prev) => [item, ...prev]);
      if (data.apiKeyNotice) {
        setApiKeyNotice(data.apiKeyNotice);
      } else {
        setApiKeyNotice('');
      }
      onCreated('story');
      playSuccessChime();
      speakTeacher(`${item.title}! Are you ready for a story? ${item.scenes?.[0]?.caption || ''} What do you think will happen next?`, 'en-US');
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      const clean = raw.replace(/\{.*?\}/g, '').trim();
      setStoryError(clean || 'Unable to create story right now. Try a starter idea below!');
    } finally {
      setStoryLoading(false);
    }
  };

  // Drawing Canvas Handlers
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = e.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handleDrawDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);

    if (activeStamp) {
      playPopSound();
      ctx.font = '40px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(activeStamp, pt.x, pt.y);
      setStrokeCount((c) => c + 1);
      undoStackRef.current.push(canvas.toDataURL());
      return;
    }

    isDrawingRef.current = true;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = brushColor;
    ctx.lineWidth = brushSize;
  };

  const handleDrawMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handleDrawUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    setStrokeCount((c) => c + 1);
    const canvas = drawCanvasRef.current;
    if (canvas) {
      undoStackRef.current.push(canvas.toDataURL());
    }
  };

  const handleUndo = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas || undoStackRef.current.length <= 1) return;
    undoStackRef.current.pop();
    const prevUrl = undoStackRef.current[undoStackRef.current.length - 1];
    const img = new Image();
    img.onload = () => {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      ctx?.drawImage(img, 0, 0);
    };
    img.src = prevUrl;
  };

  const handleClearCanvas = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFDF7';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setStrokeCount(0);
    undoStackRef.current = [canvas.toDataURL()];
  };

  const handleSaveArtwork = async () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const item: ArtworkItem = {
      id: `art-${Date.now()}`,
      childId: activeChild.id,
      title: artTitle.trim() || `${activeChild.name}’s Creation`,
      childAge: activeChild.age,
      createdAt: Date.now(),
      dataUrl: canvas.toDataURL('image/png'),
      strokeCount,
    };
    await mediaDb.saveArtwork(item);
    setArtworks((prev) => [item, ...prev]);
    setArtTitle('');
    setArtSavedNotice('Artwork saved to Mommy & Daddy’s portfolio!');
    playSuccessChime();
    onCreated('art');
    setTimeout(() => setArtSavedNotice(''), 3500);
  };

  return (
    <section className="space-y-6">
      {/* 1. Imagination Storyteller */}
      <div className="bg-white border border-[#E8DFD1] rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-xl font-semibold text-[#2B241D] flex items-center gap-2">
              <BookHeart className="w-5 h-5 text-[#E07A5F]" />
              Imagination Story Illustrator
            </h2>
            <p className="text-xs text-[#6E6155] mt-0.5">
              Speak or tap what {activeChild.name} is imagining — we illustrate the story and share insights with parents.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 mb-3">
          <input
            type="text"
            value={childIdea}
            onChange={(e) => setChildIdea(e.target.value)}
            placeholder="e.g., A little yellow duck flying on a rainbow cloud"
            className="flex-1 px-4 py-2.5 min-h-[44px] rounded-xl border border-[#DDD1BE] bg-[#FDF9F0] text-sm text-[#2B241D] focus:outline-none focus:border-[#3D7A5A]"
          />
          <button
            type="button"
            onClick={dictateChildIdea}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              isListeningIdea
                ? 'bg-[#E07A5F] text-white border-[#E07A5F]'
                : 'bg-[#F7F1E5] text-[#2B241D] border-[#DDD1BE]'
            }`}
          >
            <Mic className="w-4 h-4" />
            {isListeningIdea ? 'Listening...' : 'Speak Idea'}
          </button>
          <button
            type="button"
            onClick={() => generateStory()}
            disabled={storyLoading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#3D7A5A] hover:bg-[#316348] disabled:opacity-60 text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            {storyLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Illustrate Story
          </button>
        </div>

        {/* Simple visual starter prompts for toddlers */}
        <div className="flex flex-wrap gap-2 mb-4">
          {[
            'A friendly bear baking strawberry cupcakes',
            'A sleepy turtle floating on a leaf boat',
            'Two butterflies dancing in a flower garden',
          ].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setChildIdea(preset);
                generateStory(preset);
              }}
              className="px-3 py-1.5 rounded-lg bg-[#FDF9F0] border border-[#E8DFD1] hover:border-[#3D7A5A] text-xs text-[#5C5045] cursor-pointer"
            >
              {preset}
            </button>
          ))}
        </div>

        {storyError && <p className="text-xs text-[#B91C1C] mb-3">{storyError}</p>}

        {activeStory && (
          <div className="bg-[#FDF9F0] border border-[#E8DFD1] rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#2B241D]">
                  {activeStory.title} · <span className="text-[#3D7A5A]">{activeStory.chineseTitle}</span>
                </h3>
                <p className="text-xs text-[#7A6D61]">Inspired by: “{activeStory.childIdea}”</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  speakTeacher(
                    `${activeStory.title}! Are you ready? Let us begin. ${activeStory.scenes
                      .map((s, i) => `${s.caption}${i < activeStory.scenes.length - 1 ? ' What happens next?' : ' The end! Did you like it?'}`)
                      .join(' ')}`,
                    'en-US'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#3D7A5A] text-white text-xs font-semibold cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                Read Story Aloud
              </button>
            </div>

            {/* 4 Illustrated Story Scenes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {activeStory.scenes.map((scene, sIdx) => {
                const pal = SCENE_PALETTES[scene.palette] || SCENE_PALETTES.sunny;
                return (
                  <div
                    key={sIdx}
                    onClick={() => speakTeacher(scene.caption, 'en-US')}
                    className="bg-white border border-[#E8DFD1] rounded-xl overflow-hidden cursor-pointer hover:border-[#3D7A5A] transition-colors"
                  >
                    <svg viewBox="0 0 240 140" className="w-full h-32 block" aria-hidden="true">
                      <rect width="240" height="140" fill={pal.bg} />
                      <circle cx="195" cy="30" r="16" fill={pal.accent} opacity="0.28" />
                      <path d="M0,110 Q60,82 135,108 T240,100 L240,140 L0,140 Z" fill={pal.hill} />
                      <text x="120" y="76" fontSize="48" textAnchor="middle" dominantBaseline="middle">
                        {scene.heroEmoji}
                      </text>
                      <text x="48" y="45" fontSize="22" textAnchor="middle">
                        {scene.propEmojis?.[0] || '✨'}
                      </text>
                      <text x="192" y="90" fontSize="22" textAnchor="middle">
                        {scene.propEmojis?.[1] || '🌿'}
                      </text>
                    </svg>
                    <div className="p-3">
                      <p className="text-[11px] font-medium text-[#7A6D61]">
                        Scene {sIdx + 1} · {scene.settingLabel}
                      </p>
                      <p className="text-xs font-medium text-[#2B241D] mt-1 leading-snug">{scene.caption}</p>
                      <p className="text-xs text-[#3D7A5A] mt-1">{scene.chineseCaption}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="bg-white border border-[#E8DFD1] rounded-xl p-3.5">
              <p className="text-xs font-semibold text-[#92400E]">What {activeChild.name} Is Imagining (Parent Note)</p>
              <p className="text-sm text-[#2B241D] mt-0.5">{activeStory.parentNote}</p>
            </div>

            {/* Child Story Recording Studio */}
            <div className="bg-white border border-[#E8DFD1] rounded-xl p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-semibold text-[#2B241D] flex items-center gap-1.5">
                    <Mic className="w-3.5 h-3.5 text-[#E07A5F]" />
                    Record {activeChild.name} Telling This Story
                  </h4>
                  <p className="text-[11px] text-[#7A6D61]">
                    Let your child narrate their story in their own sweet words to save as a family audio keepsake!
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {!isRecordingStoryVoice ? (
                    <button
                      type="button"
                      onClick={startRecordingStoryVoice}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E07A5F] hover:bg-[#C9654B] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Mic className="w-3.5 h-3.5" />
                      Record My Story Voice
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopRecordingStoryVoice}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2B241D] text-white text-xs font-semibold cursor-pointer"
                    >
                      Stop Recording
                    </button>
                  )}
                  {storyVoiceUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        const audio = new Audio(storyVoiceUrl);
                        audio.play().catch(() => {});
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#3D7A5A] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Play Recording
                    </button>
                  )}
                  {storyVoiceBlob && (
                    <button
                      type="button"
                      onClick={saveStoryVoiceToKeepsake}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#CA8A04] text-white text-xs font-semibold cursor-pointer"
                    >
                      Save to Keepsakes
                    </button>
                  )}
                </div>
              </div>
              {storySavedNotice && (
                <p className="text-xs font-medium text-[#2B5B41] bg-[#F4FAF6] border border-[#D4E9DB] px-3 py-1.5 rounded-lg">
                  {storySavedNotice}
                </p>
              )}
            </div>

            {apiKeyNotice && (
              <div className="bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] rounded-xl px-3.5 py-2.5 text-xs flex items-center gap-2">
                <span>💡 {apiKeyNotice}</span>
              </div>
            )}
          </div>
        )}

        {savedStories.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 mt-4">
            <div className="flex flex-wrap gap-2">
              {savedStories.slice(0, 5).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setActiveStory(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                    activeStory?.id === st.id
                      ? 'bg-[#2B241D] text-white border-[#2B241D]'
                      : 'bg-[#FDF9F0] text-[#5C5045] border-[#E8DFD1]'
                  }`}
                >
                  {st.title}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={async () => {
                await Promise.all(savedStories.map((s) => mediaDb.deleteStory(s.id)));
                setSavedStories([]);
                setActiveStory(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DDD1BE] bg-white hover:bg-[#FAF4E8] text-xs font-medium text-[#5C5045] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 text-[#B91C1C]" />
              Clear Saved Stories
            </button>
          </div>
        )}
      </div>

      {/* 2. Drawing Studio & Art Portfolio */}
      <div className="bg-white border border-[#E8DFD1] rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-xl font-semibold text-[#2B241D] flex items-center gap-2">
              <Palette className="w-5 h-5 text-[#3D7A5A]" />
              Cozy Drawing Studio & Art Archive
            </h2>
            <p className="text-xs text-[#6E6155] mt-0.5">
              Freehand crayons and stamps — save every artwork with date & age to watch your child’s creativity grow.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 mb-3">
          <div className="flex items-center gap-1.5">
            {CRAYON_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setBrushColor(c);
                  setActiveStamp(null);
                }}
                style={{ backgroundColor: c }}
                aria-label={`Color ${c}`}
                className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform ${
                  brushColor === c && !activeStamp ? 'border-[#2B241D] scale-110' : 'border-white shadow-sm'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1 bg-[#F7F1E5] p-1 rounded-xl">
            {[
              { label: 'Fine', size: 4 },
              { label: 'Medium', size: 9 },
              { label: 'Crayon', size: 16 },
            ].map((b) => (
              <button
                key={b.label}
                type="button"
                onClick={() => {
                  setBrushSize(b.size);
                  setActiveStamp(null);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                  brushSize === b.size && !activeStamp ? 'bg-white text-[#2B241D] shadow-sm' : 'text-[#6E6155]'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 bg-[#F7F1E5] p-1 rounded-xl">
            {STAMPS.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setActiveStamp(activeStamp === st ? null : st)}
                className={`w-8 h-8 rounded-lg text-base flex items-center justify-center cursor-pointer ${
                  activeStamp === st ? 'bg-white shadow-sm ring-1 ring-[#3D7A5A]' : ''
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={handleUndo}
              className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-lg border border-[#DDD1BE] text-xs font-medium text-[#5C5045] hover:bg-[#F7F1E5] cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              Undo
            </button>
            <button
              type="button"
              onClick={handleClearCanvas}
              className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-lg border border-[#DDD1BE] text-xs font-medium text-[#5C5045] hover:bg-[#F7F1E5] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>
        </div>

        <div ref={drawContainerRef} className="w-full rounded-2xl border border-[#E8DFD1] overflow-hidden touch-none">
          <canvas
            ref={drawCanvasRef}
            width={880}
            height={360}
            onPointerDown={handleDrawDown}
            onPointerMove={handleDrawMove}
            onPointerUp={handleDrawUp}
            onPointerLeave={handleDrawUp}
            className="w-full h-64 sm:h-80 block cursor-crosshair bg-[#FFFDF7]"
          />
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mt-3">
          <input
            type="text"
            value={artTitle}
            onChange={(e) => setArtTitle(e.target.value)}
            placeholder={`Title for ${activeChild.name}’s drawing (optional)`}
            className="flex-1 px-4 py-2.5 min-h-[42px] rounded-xl border border-[#DDD1BE] bg-[#FDF9F0] text-sm text-[#2B241D]"
          />
          <button
            type="button"
            onClick={handleSaveArtwork}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-[#3D7A5A] hover:bg-[#316348] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Save Artwork
          </button>
        </div>

        {artSavedNotice && (
          <p className="text-xs font-medium text-[#3D7A5A] mt-2 flex items-center gap-1.5">
            <Brush className="w-3.5 h-3.5" />
            {artSavedNotice}
          </p>
        )}

        {artworks.length > 0 && (
          <div className="mt-5 pt-4 border-t border-[#EFE6D7]">
            <div className="flex items-center justify-between gap-2 mb-3">
              <p className="text-xs font-semibold text-[#7A6D61]">
                Saved Drawings ({artworks.length})
              </p>
              <button
                type="button"
                onClick={async () => {
                  await Promise.all(artworks.map((a) => mediaDb.deleteArtwork(a.id)));
                  setArtworks([]);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DDD1BE] bg-white hover:bg-[#FAF4E8] text-xs font-medium text-[#5C5045] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 text-[#B91C1C]" />
                Clear Drawings
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {artworks.slice(0, 4).map((art) => (
                <div key={art.id} className="relative bg-[#FDF9F0] border border-[#E8DFD1] rounded-xl p-2.5">
                  <button
                    type="button"
                    onClick={async () => {
                      await mediaDb.deleteArtwork(art.id);
                      setArtworks((prev) => prev.filter((x) => x.id !== art.id));
                    }}
                    aria-label={`Delete ${art.title}`}
                    className="absolute top-3.5 right-3.5 p-1.5 rounded-lg bg-white/90 border border-[#E8DFD1] text-[#7A6D61] hover:text-[#B91C1C] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <img src={art.dataUrl} alt={art.title} className="w-full h-24 object-contain bg-white rounded-lg mb-2" />
                  <p className="text-xs font-semibold text-[#2B241D] truncate">{art.title}</p>
                  <p className="text-[11px] text-[#7A6D61]">
                    Age {art.childAge} · {new Date(art.createdAt).toLocaleDateString()}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
