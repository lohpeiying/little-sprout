import React, { useEffect, useState } from 'react';
import {
  ArtworkItem,
  ChildProfile,
  ExerciseRecordingItem,
  ImaginedStoryItem,
  PhotoDiscoveryItem,
  VoiceRecordingItem,
} from '../types';
import { AGE_TIERS, CURRICULUM_WORDS } from '../data/curriculum';
import { mediaDb } from '../utils/mediaDb';
import { AvatarSvg } from './AvatarSvg';
import {
  Check,
  Clock,
  Loader2,
  Mic,
  Palette,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  UserCog,
  UserPlus,
  Video,
  X,
} from 'lucide-react';

interface ParentDashboardViewProps {
  activeChild: ChildProfile;
  allChildren: ChildProfile[];
  onSelectChild: (id: string) => void;
  onUpdateDailyLimit: (minutes: number) => void;
  onResetScreenTimer: () => void;
  onCreateProfile?: () => void;
  onEditProfile?: () => void;
  onRenameChild?: (newName: string) => void;
  breakIntervalMin?: 5 | 10 | 15;
  breakSecondsElapsed?: number;
  breakPaused?: boolean;
  onChangeBreakInterval?: (min: 5 | 10 | 15) => void;
  onToggleBreakPause?: () => void;
  onResetBreakTimer?: () => void;
}

interface AiParentInsights {
  overallSummary: string;
  strengths: string[];
  growthFocus: string[];
  weeklySuggestions: {
    area: string;
    title: string;
    inAppPractice: string;
    screenFreeIdea: string;
  }[];
}

const ExerciseVideoPlayer: React.FC<{ blob: Blob }> = ({ blob }) => {
  const [url, setUrl] = useState<string>('');
  useEffect(() => {
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [blob]);
  if (!url) return null;
  return <video controls src={url} className="w-full h-40 rounded-lg bg-black object-cover" />;
};

export const ParentDashboardView: React.FC<ParentDashboardViewProps> = ({
  activeChild,
  allChildren,
  onSelectChild,
  onUpdateDailyLimit,
  onResetScreenTimer,
  onCreateProfile,
  onEditProfile,
  onRenameChild,
  breakIntervalMin = 10,
  breakSecondsElapsed = 0,
  breakPaused = false,
  onChangeBreakInterval,
  onToggleBreakPause,
  onResetBreakTimer,
}) => {
  const [voices, setVoices] = useState<VoiceRecordingItem[]>([]);
  const [exercises, setExercises] = useState<ExerciseRecordingItem[]>([]);
  const [artworks, setArtworks] = useState<ArtworkItem[]>([]);
  const [stories, setStories] = useState<ImaginedStoryItem[]>([]);
  const [discoveries, setDiscoveries] = useState<PhotoDiscoveryItem[]>([]);

  const [aiInsights, setAiInsights] = useState<AiParentInsights | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(activeChild.name);

  useEffect(() => {
    setEditingName(false);
    setNameDraft(activeChild.name);
  }, [activeChild.id, activeChild.name]);

  const loadChildMedia = async () => {
    const [v, e, a, s, d] = await Promise.all([
      mediaDb.getVoices(),
      mediaDb.getExercises(),
      mediaDb.getArtworks(),
      mediaDb.getStories(),
      mediaDb.getDiscoveries(),
    ]);
    setVoices(v.filter((x) => x.childId === activeChild.id));
    setExercises(e.filter((x) => x.childId === activeChild.id));
    setArtworks(a.filter((x) => x.childId === activeChild.id));
    setStories(s.filter((x) => x.childId === activeChild.id));
    setDiscoveries(d.filter((x) => x.childId === activeChild.id));
  };

  useEffect(() => {
    loadChildMedia();
    setAiInsights(null);
    setInsightsError('');
  }, [activeChild.id]);

  const tierInfo = AGE_TIERS.find((t) => t.id === activeChild.ageTier) || AGE_TIERS[0];
  const minutesUsed = Math.round((activeChild.stats.screenSecondsToday / 60) * 10) / 10;

  const generateAiSuggestions = async () => {
    setInsightsLoading(true);
    setInsightsError('');
    try {
      const masteredLabels = activeChild.stats.wordsMastered.map(
        (id) => CURRICULUM_WORDS.find((w) => w.id === id)?.english || id
      );
      const res = await fetch('/api/parent-insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          childName: activeChild.name,
          childAge: activeChild.age,
          ageTierLabel: tierInfo.name,
          stats: activeChild.stats.activityCounts,
          masteredWords: masteredLabels,
          screenMinutesToday: minutesUsed,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to generate suggestions');
      setAiInsights(data);
    } catch (err) {
      setInsightsError(err instanceof Error ? err.message : 'Failed to load suggestions.');
    } finally {
      setInsightsLoading(false);
    }
  };

  const playBlobAudio = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.onended = () => URL.revokeObjectURL(url);
    audio.play().catch(() => {});
  };

  return (
    <section className="space-y-6">
      {/* Header & Child Switcher */}
      <div className="bg-white border border-[#E8DFD1] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-[#2B241D]">
            Parent Dashboard · Progress & Wellness
          </h2>
          <p className="text-xs text-[#6E6155] mt-0.5">
            Track bilingual growth, screen-time limits (Singapore HPB aligned), artwork progression, and recorded activities.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {allChildren.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelectChild(c.id)}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                c.id === activeChild.id
                  ? 'bg-[#2B241D] text-white border-[#2B241D]'
                  : 'bg-[#FDF9F0] text-[#2B241D] border-[#E8DFD1]'
              }`}
            >
              <AvatarSvg avatar={c.avatar} size={24} />
              {c.name} · Age {c.age}
            </button>
          ))}
          {onEditProfile && (
            <button
              type="button"
              onClick={onEditProfile}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-[#DDD1BE] bg-white hover:bg-[#F7F1E5] text-xs font-semibold text-[#2B241D] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserCog className="w-3.5 h-3.5 text-[#E07A5F]" />
              Edit / Delete
            </button>
          )}
          {onCreateProfile && (
            <button
              type="button"
              onClick={onCreateProfile}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-[#3D7A5A] bg-[#3D7A5A] hover:bg-[#316348] text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Add Child
            </button>
          )}
        </div>
      </div>

      {/* KPI & Screen Time Wellness Strip */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
        <div className="md:col-span-5 bg-white border border-[#E8DFD1] rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#2B241D] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#3D7A5A]" />
              Screen Time Wellness (Singapore Guidelines)
            </h3>
            <button
              type="button"
              onClick={onResetScreenTimer}
              className="text-xs font-medium text-[#3D7A5A] hover:underline cursor-pointer"
            >
              Reset Today
            </button>
          </div>
          <p className="text-xs text-[#6E6155] leading-relaxed">{tierInfo.singaporeNote}</p>
          {activeChild.age === 1 && (
            <p className="text-xs text-[#2B5B41] bg-[#F4FAF6] border border-[#D4E9DB] rounded-xl px-3 py-2 leading-relaxed">
              Under 18 months tip: Use <strong>Songs → 护眼听歌模式</strong> for screen-down
              audio songs or parent-led off-screen play while keeping all Sprout activities ready for co-play.
            </p>
          )}

          <div className="pt-1">
            <div className="flex justify-between text-xs font-medium mb-1 tabular-nums">
              <span>Used today: {minutesUsed} min</span>
              <span>Limit: {activeChild.stats.dailyLimitMinutes} min</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-[#EFE6D7] overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  minutesUsed >= activeChild.stats.dailyLimitMinutes ? 'bg-[#E07A5F]' : 'bg-[#3D7A5A]'
                }`}
                style={{
                  width: `${Math.min(100, (minutesUsed / Math.max(1, activeChild.stats.dailyLimitMinutes)) * 100)}%`,
                }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <label className="text-xs font-medium text-[#5C5045]">
              Daily Session Limit (&lt;1 hr HPB):
            </label>
            <select
              value={Math.min(55, activeChild.stats.dailyLimitMinutes)}
              onChange={(e) => onUpdateDailyLimit(Number(e.target.value))}
              className="px-2.5 py-1.5 rounded-lg border border-[#DDD1BE] bg-[#FDF9F0] text-xs font-medium"
            >
              {[1, 5, 10, 15, 20, 30, 45, 55].map((m) => (
                <option key={m} value={m}>
                  {m} {m === 1 ? 'minute' : 'minutes'} / day
                </option>
              ))}
            </select>
          </div>

          {onChangeBreakInterval && (
            <div className="pt-3 border-t border-[#EFE6D7] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#2B241D]">
                  Session Break Reminder
                </span>
                <span className="text-xs font-mono text-[#3D7A5A] tabular-nums">
                  {(() => {
                    const rem = Math.max(0, breakIntervalMin * 60 - breakSecondsElapsed);
                    return `${String(Math.floor(rem / 60)).padStart(2, '0')}:${String(rem % 60).padStart(2, '0')}`;
                  })()}{' '}
                  until break
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 bg-[#F7F1E5] p-1 rounded-lg">
                  {([5, 10, 15] as const).map((min) => (
                    <button
                      key={min}
                      type="button"
                      onClick={() => onChangeBreakInterval(min)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                        breakIntervalMin === min
                          ? 'bg-[#3D7A5A] text-white'
                          : 'text-[#5C5045]'
                      }`}
                    >
                      {min} minutes
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  {onToggleBreakPause && (
                    <button
                      type="button"
                      onClick={onToggleBreakPause}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#DDD1BE] bg-white text-xs font-semibold text-[#2B241D] cursor-pointer"
                    >
                      {breakPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                      {breakPaused ? 'Resume' : 'Pause'}
                    </button>
                  )}
                  {onResetBreakTimer && (
                    <button
                      type="button"
                      onClick={onResetBreakTimer}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#DDD1BE] bg-white text-xs font-semibold text-[#5C5045] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="md:col-span-7 bg-white border border-[#E8DFD1] rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            {editingName && onRenameChild ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = nameDraft.trim();
                  if (clean) onRenameChild(clean);
                  setEditingName(false);
                }}
                className="flex flex-wrap items-center gap-1.5"
              >
                <span className="text-sm font-semibold text-[#2B241D]">
                  Learning Activity & High Scores:
                </span>
                <input
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  maxLength={24}
                  autoFocus
                  className="px-2.5 py-1 rounded-lg border border-[#3D7A5A] bg-[#FDF9F0] text-sm font-semibold text-[#2B241D] w-36"
                />
                <button
                  type="submit"
                  aria-label="Save child name"
                  className="p-1.5 rounded-lg bg-[#3D7A5A] text-white cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNameDraft(activeChild.name);
                    setEditingName(false);
                  }}
                  aria-label="Cancel rename"
                  className="p-1.5 rounded-lg border border-[#DDD1BE] text-[#6E6155] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-[#2B241D]">
                  Learning Activity & High Scores ({activeChild.name})
                </h3>
                {onRenameChild && (
                  <button
                    type="button"
                    onClick={() => {
                      setNameDraft(activeChild.name);
                      setEditingName(true);
                    }}
                    aria-label="Edit child name"
                    className="p-1.5 rounded-lg border border-[#E8DFD1] bg-[#FDF9F0] hover:border-[#3D7A5A] text-[#6E6155] hover:text-[#2B241D] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
            <div className="p-3 rounded-xl bg-[#FDF9F0] border border-[#EFE6D7]">
              <p className="text-xs text-[#7A6D61]">English & Phonics</p>
              <p className="text-xl font-bold font-mono text-[#2B241D] mt-0.5">
                {activeChild.stats.activityCounts.english}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#FDF9F0] border border-[#EFE6D7]">
              <p className="text-xs text-[#7A6D61]">中文 Words</p>
              <p className="text-xl font-bold font-mono text-[#2B241D] mt-0.5">
                {activeChild.stats.activityCounts.chinese}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#FDF9F0] border border-[#EFE6D7]">
              <p className="text-xs text-[#7A6D61]">Math & Numbers</p>
              <p className="text-xl font-bold font-mono text-[#2B241D] mt-0.5">
                {activeChild.stats.activityCounts.numbers + (activeChild.stats.activityCounts.math || 0)}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#FDF9F0] border border-[#EFE6D7]">
              <p className="text-xs text-[#7A6D61]">Words Mastered</p>
              <p className="text-xl font-bold font-mono text-[#3D7A5A] mt-0.5">
                {activeChild.stats.wordsMastered.length}
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#EFE6D7] flex flex-wrap gap-4 text-xs text-[#5C5045] tabular-nums">
            <span>Canvas Best: <strong className="font-mono text-[#2B241D]">{activeChild.stats.highScores.canvasTap[activeChild.ageTier]}</strong></span>
            <span>Writing Best: <strong className="font-mono text-[#2B241D]">{activeChild.stats.highScores.writing?.[activeChild.ageTier] || 0}</strong></span>
            <span>Math Best: <strong className="font-mono text-[#2B241D]">{activeChild.stats.highScores.math?.[activeChild.ageTier] || 0}</strong></span>
            <span>Matching Best: <strong className="font-mono text-[#2B241D]">{activeChild.stats.highScores.matching[activeChild.ageTier]}</strong></span>
            <span>Puzzle Best: <strong className="font-mono text-[#2B241D]">{activeChild.stats.highScores.puzzle[activeChild.ageTier]}</strong></span>
            <span>Voice Best: <strong className="font-mono text-[#2B241D]">{activeChild.stats.highScores.voice[activeChild.ageTier]}</strong></span>
          </div>
        </div>
      </div>

      {/* Customized Skill Improvement Suggestions */}
      <div className="bg-white border border-[#E8DFD1] rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-lg font-semibold text-[#2B241D] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#D97706]" />
              Customized Skill Improvement Suggestions
            </h3>
            <p className="text-xs text-[#6E6155]">
              Personalized bilingual & screen-free home play recommendations based on {activeChild.name}’s current progress.
            </p>
          </div>
          <button
            type="button"
            onClick={generateAiSuggestions}
            disabled={insightsLoading}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-[#3D7A5A] hover:bg-[#316348] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
          >
            {insightsLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Generate Tailored Plan
          </button>
        </div>

        {insightsError && <p className="text-xs text-[#B91C1C] mb-3">{insightsError}</p>}

        {aiInsights ? (
          <div className="space-y-4">
            <p className="text-sm text-[#2B241D] bg-[#FDF9F0] border border-[#EFE6D7] rounded-xl p-4">
              {aiInsights.overallSummary}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-[#F4FAF6] border border-[#D4E9DB]">
                <p className="text-xs font-semibold text-[#2B5B41] mb-2">Observed Strengths</p>
                <ul className="space-y-1.5 text-sm text-[#2B241D] list-disc pl-4">
                  {aiInsights.strengths.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
              <div className="p-4 rounded-xl bg-[#FFF8F3] border border-[#F3D7C8]">
                <p className="text-xs font-semibold text-[#9A3412] mb-2">Gentle Growth Focus</p>
                <ul className="space-y-1.5 text-sm text-[#2B241D] list-disc pl-4">
                  {aiInsights.growthFocus.map((g, i) => <li key={i}>{g}</li>)}
                </ul>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {aiInsights.weeklySuggestions.map((sug, idx) => (
                <div key={idx} className="p-4 rounded-xl bg-[#FDF9F0] border border-[#E8DFD1]">
                  <p className="text-[11px] font-semibold text-[#3D7A5A]">{sug.area}</p>
                  <h4 className="text-sm font-bold text-[#2B241D] mt-0.5">{sug.title}</h4>
                  <p className="text-xs text-[#5C5045] mt-2">
                    <strong>In-app (3 min):</strong> {sug.inAppPractice}
                  </p>
                  <p className="text-xs text-[#5C5045] mt-1.5">
                    <strong>Screen-free play:</strong> {sug.screenFreeIdea}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#7A6D61]">
            Click “Generate Tailored Plan” to receive age-specific English, Mandarin, and screen-free play ideas for {activeChild.name}.
          </p>
        )}
      </div>

      {/* Recorded Voice, Exercise Clips, Art Timeline & Imagination Review */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Voice & Singing Recordings */}
        <div className="bg-white border border-[#E8DFD1] rounded-2xl p-5">
          <h3 className="text-base font-semibold text-[#2B241D] flex items-center gap-2 mb-3">
            <Mic className="w-4 h-4 text-[#E07A5F]" />
            Child Voice & Singing Recordings ({voices.length})
          </h3>
          {voices.length === 0 ? (
            <p className="text-xs text-[#7A6D61]">
              No voice or singing clips recorded yet. Try Voice Practice in Words & Math or Record Singing in Songs!
            </p>
          ) : (
            <div className="space-y-2.5">
              {voices.map((v) => (
                <div key={v.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#FDF9F0] border border-[#EFE6D7]">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#2B241D] truncate">
                      {v.kind === 'singing' ? '🎵 ' : ''}
                      {v.wordLabel}
                    </p>
                    <p className="text-[11px] text-[#7A6D61]">
                      {v.kind === 'singing' ? v.spokenTranscript : `Heard: “${v.spokenTranscript}”`} · {new Date(v.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => playBlobAudio(v.audioBlob)}
                      className="p-2 rounded-lg bg-[#3D7A5A] text-white cursor-pointer"
                      aria-label="Play voice clip"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await mediaDb.deleteVoice(v.id);
                        loadChildMedia();
                      }}
                      className="p-2 rounded-lg text-[#7A6D61] hover:text-[#B91C1C] cursor-pointer"
                      aria-label="Delete voice clip"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Exercise Action Recordings */}
        <div className="bg-white border border-[#E8DFD1] rounded-2xl p-5">
          <h3 className="text-base font-semibold text-[#2B241D] flex items-center gap-2 mb-3">
            <Video className="w-4 h-4 text-[#3D7A5A]" />
            Recorded Stretch & Exercise Actions ({exercises.length})
          </h3>
          {exercises.length === 0 ? (
            <p className="text-xs text-[#7A6D61]">No exercise clips yet. Record a stretch routine in the Move tab!</p>
          ) : (
            <div className="space-y-3">
              {exercises.map((ex) => (
                <div key={ex.id} className="p-3 rounded-xl bg-[#FDF9F0] border border-[#EFE6D7]">
                  <div className="flex items-center justify-between mb-1.5">
                    <div>
                      <p className="text-sm font-semibold text-[#2B241D]">{ex.routineTitle}</p>
                      <p className="text-[11px] text-[#7A6D61]">
                        {ex.durationSec}s · {new Date(ex.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await mediaDb.deleteExercise(ex.id);
                        loadChildMedia();
                      }}
                      className="p-1.5 text-[#7A6D61] hover:text-[#B91C1C] cursor-pointer"
                      aria-label="Delete exercise log"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {ex.videoBlob ? (
                    <ExerciseVideoPlayer blob={ex.videoBlob} />
                  ) : (
                    <p className="text-xs text-[#5C5045]">{ex.note}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Art Development Timeline & Imagination Stories */}
      <div className="bg-white border border-[#E8DFD1] rounded-2xl p-5 space-y-4">
        <h3 className="text-base font-semibold text-[#2B241D] flex items-center gap-2">
          <Palette className="w-4 h-4 text-[#E07A5F]" />
          Art Development Portfolio & Imagination Log
        </h3>

        {artworks.length === 0 && stories.length === 0 && discoveries.length === 0 ? (
          <p className="text-xs text-[#7A6D61]">
            Drawings, imagination stories, and photo discoveries will appear here so you can monitor development over time.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {artworks.map((art) => (
              <div key={art.id} className="relative p-3 rounded-xl bg-[#FDF9F0] border border-[#E8DFD1]">
                <button
                  type="button"
                  onClick={async () => {
                    await mediaDb.deleteArtwork(art.id);
                    loadChildMedia();
                  }}
                  aria-label="Delete artwork"
                  className="absolute top-3 right-3 p-1.5 rounded-lg bg-white border border-[#E8DFD1] text-[#7A6D61] hover:text-[#B91C1C] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <img src={art.dataUrl} alt={art.title} className="w-full h-32 object-contain bg-white rounded-lg mb-2" />
                <p className="text-sm font-semibold text-[#2B241D]">{art.title}</p>
                <p className="text-[11px] text-[#6E6155] tabular-nums">
                  Age {art.childAge} · {art.strokeCount} strokes · {new Date(art.createdAt).toLocaleDateString()}
                </p>
              </div>
            ))}
            {stories.map((st) => (
              <div key={st.id} className="p-3.5 rounded-xl bg-[#FDF9F0] border border-[#E8DFD1]">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] font-semibold text-[#92400E]">Imagined Story</p>
                  <button
                    type="button"
                    onClick={async () => {
                      await mediaDb.deleteStory(st.id);
                      loadChildMedia();
                    }}
                    aria-label="Delete story"
                    className="p-1 text-[#7A6D61] hover:text-[#B91C1C] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-sm font-bold text-[#2B241D] mt-0.5">{st.title}</p>
                <p className="text-xs text-[#5C5045] mt-1">{st.parentNote}</p>
              </div>
            ))}
            {discoveries.map((disc) => (
              <div key={disc.id} className="relative p-3 rounded-xl bg-[#FDF9F0] border border-[#E8DFD1]">
                <button
                  type="button"
                  onClick={async () => {
                    await mediaDb.deleteDiscovery(disc.id);
                    loadChildMedia();
                  }}
                  aria-label="Delete photo discovery"
                  className="absolute top-3 right-3 p-1.5 rounded-lg bg-white border border-[#E8DFD1] text-[#7A6D61] hover:text-[#B91C1C] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <img src={disc.imageDataUrl} alt={disc.englishWord} className="w-full h-24 object-cover rounded-lg mb-2" />
                <p className="text-sm font-semibold text-[#2B241D]">
                  {disc.englishWord} · {disc.chineseWord}
                </p>
                <p className="text-[11px] text-[#5C5045] mt-0.5">{disc.teachParentPrompt}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
