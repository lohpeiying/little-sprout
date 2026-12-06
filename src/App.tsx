import React, { useEffect, useRef, useState } from 'react';
import {
  AgeTierId,
  AvatarConfig,
  ChildProfile,
  GameLanguage,
  MainSection,
  PetState,
} from './types';
import { AGE_TIERS, INITIAL_CHILDREN, PET_CATALOG } from './data/curriculum';
import { isGlobalMuted, setGlobalMuted } from './utils/audio';
import { mediaDb } from './utils/mediaDb';
import { AvatarSvg } from './components/AvatarSvg';
import { LearningGamesHub } from './components/LearningGamesHub';
import { SongsAndStoriesView } from './components/SongsAndStoriesView';
import { StretchAndMoveView } from './components/StretchAndMoveView';
import { PhotoExplorerView } from './components/PhotoExplorerView';
import { VirtualPetView } from './components/VirtualPetView';
import { StoryAndArtStudioView } from './components/StoryAndArtStudioView';
import { ParentDashboardView } from './components/ParentDashboardView';
import { AvatarCustomizerModal, ProfileModalSavePayload } from './components/AvatarCustomizerModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { IntroLandingPage } from './components/IntroLandingPage';
import { ProfileSetupPage } from './components/ProfileSetupPage';
import {
  Clock,
  Coffee,
  Home,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  UserCog,
  UserPlus,
  Volume2,
  VolumeX,
} from 'lucide-react';

const STORAGE_KEY = 'little-sprout-children-v1';
const CLEAN_RECORDS_MIGRATION_KEY = 'little-sprout-clean-records-v1';
const GAME_LANG_STORAGE_KEY = 'little-sprout-games-lang';
const BREAK_INTERVAL_STORAGE_KEY = 'little-sprout-break-interval-v1';
const MAX_HPB_DAILY_MINUTES = 55;

function resetPetToBlank(pet: PetState, accentColor: string): PetState {
  const petMeta = PET_CATALOG[pet.petId] || PET_CATALOG.mochi;
  return {
    petId: petMeta.petId,
    name: petMeta.name,
    species: petMeta.species,
    hunger: 85,
    hydration: 85,
    happiness: 90,
    energy: 85,
    cleanliness: 90,
    lastFedMeal: 'Not fed yet',
    scheduleCompleted: [],
    outfit: 'none',
    outfitColor: accentColor || '#E07A5F',
    hat: 'none',
    environment: 'meadow',
    decorations: [],
    nextMealDueAt: Date.now() + 5 * 60 * 1000,
    feedingIntervalMin: 5,
  };
}

function normalizeChildProfile(c: ChildProfile): ChildProfile {
  const intervalMin = c.pet?.feedingIntervalMin || 5;
  return {
    ...c,
    pet: {
      ...c.pet,
      outfit: c.pet?.outfit || 'none',
      outfitColor: c.pet?.outfitColor || '#E07A5F',
      hat: c.pet?.hat || 'none',
      environment: c.pet?.environment || 'meadow',
      decorations: Array.isArray(c.pet?.decorations) ? c.pet.decorations : [],
      feedingIntervalMin: intervalMin,
      nextMealDueAt:
        typeof c.pet?.nextMealDueAt === 'number'
          ? c.pet.nextMealDueAt
          : Date.now() + intervalMin * 60 * 1000,
    },
    stats: {
      ...c.stats,
      dailyLimitMinutes: Math.min(MAX_HPB_DAILY_MINUTES, Math.max(1, c.stats?.dailyLimitMinutes || 15)),
      highScores: {
        ...c.stats.highScores,
        math: c.stats.highScores.math || { '1-2': 0, '3-4': 0, '5-6': 0 },
        writing: c.stats.highScores.writing || { '1-2': 0, '3-4': 0, '5-6': 0 },
      },
      activityCounts: {
        ...c.stats.activityCounts,
        math: c.stats.activityCounts.math ?? 0,
        writing: c.stats.activityCounts.writing ?? 0,
      },
    },
  };
}

const PARENT_GATE_QUESTIONS = [
  { prompt: '8 × 4', answer: '32' },
  { prompt: '15 + 9', answer: '24' },
  { prompt: '7 × 6', answer: '42' },
  { prompt: '23 - 8', answer: '15' },
  { prompt: '9 × 5', answer: '45' },
  { prompt: '17 + 14', answer: '31' },
  { prompt: '6 × 8', answer: '48' },
  { prompt: '27 - 9', answer: '18' },
];

function pickRandomParentGate(excludePrompt?: string) {
  const pool = excludePrompt
    ? PARENT_GATE_QUESTIONS.filter((q) => q.prompt !== excludePrompt)
    : PARENT_GATE_QUESTIONS;
  return pool[Math.floor(Math.random() * pool.length)];
}

export default function App() {
  const shouldClearMediaOnceRef = useRef(false);

  const [children, setChildren] = useState<ChildProfile[]>(() => {
    try {
      const needsCleanReset = !localStorage.getItem(CLEAN_RECORDS_MIGRATION_KEY);
      if (needsCleanReset) {
        shouldClearMediaOnceRef.current = true;
        localStorage.setItem(CLEAN_RECORDS_MIGRATION_KEY, 'done');
      }

      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const normalized = parsed.map(normalizeChildProfile);
          if (!needsCleanReset) return normalized;

          return normalized.map((c) => {
            const freshStarter = INITIAL_CHILDREN.find((starter) => starter.id === c.id);
            if (freshStarter) return freshStarter;
            return {
              ...c,
              pet: resetPetToBlank(c.pet, c.avatar.shirtColor),
              stats: {
                ...c.stats,
                activityCounts: {
                  ...c.stats.activityCounts,
                  art: 0,
                  explore: 0,
                },
              },
            };
          });
        }
      }
    } catch {
      // ignore
    }
    return INITIAL_CHILDREN;
  });

  useEffect(() => {
    if (shouldClearMediaOnceRef.current) {
      shouldClearMediaOnceRef.current = false;
      mediaDb.clearAllExploreStoryArt().catch(() => {});
    }
  }, []);

  const [activeChildId, setActiveChildId] = useState<string>(() => children[0]?.id || 'child-mia');
  const [entryStage, setEntryStage] = useState<'intro' | 'profileSetup' | 'app'>('intro');
  const [section, setSection] = useState<MainSection>('learn');
  const [muted, setMuted] = useState<boolean>(isGlobalMuted());
  const [profileModalMode, setProfileModalMode] = useState<'edit' | 'create' | null>(null);
  const [gameLang, setGameLang] = useState<GameLanguage>(() => {
    try {
      const saved = localStorage.getItem(GAME_LANG_STORAGE_KEY);
      if (saved === 'en' || saved === 'zh') return saved;
    } catch {
      // ignore
    }
    return 'en';
  });

  // Parent gate answer when play time limit is reached
  const [parentGate, setParentGate] = useState(() => pickRandomParentGate());
  const [parentAnswer, setParentAnswer] = useState('');
  const [parentGateError, setParentGateError] = useState('');

  // Session Break Timer (5 / 10 / 15 min reminders)
  const [breakIntervalMin, setBreakIntervalMin] = useState<5 | 10 | 15>(() => {
    try {
      const saved = Number(localStorage.getItem(BREAK_INTERVAL_STORAGE_KEY));
      if (saved === 5 || saved === 10 || saved === 15) return saved;
    } catch {
      // ignore
    }
    return 10;
  });
  const [breakSecondsElapsed, setBreakSecondsElapsed] = useState(0);
  const [breakPaused, setBreakPaused] = useState(false);
  const [showBreakReminder, setShowBreakReminder] = useState(false);

  const activeChild = children.find((c) => c.id === activeChildId) || children[0];
  const tierInfo = AGE_TIERS.find((t) => t.id === activeChild.ageTier) || AGE_TIERS[0];

  const totalLimitSeconds = activeChild.stats.dailyLimitMinutes * 60;
  const remainingSeconds = Math.max(0, totalLimitSeconds - activeChild.stats.screenSecondsToday);
  const isTimeUp = remainingSeconds <= 0;

  // Rotate parent math gate question each time the lock activates
  useEffect(() => {
    if (isTimeUp) {
      setParentGate((prev) => pickRandomParentGate(prev.prompt));
      setParentAnswer('');
      setParentGateError('');
    }
  }, [isTimeUp, activeChild.id]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(children));
    } catch {
      // ignore quota
    }
  }, [children]);

  useEffect(() => {
    try {
      localStorage.setItem(GAME_LANG_STORAGE_KEY, gameLang);
    } catch {
      // ignore quota
    }
  }, [gameLang]);

  useEffect(() => {
    try {
      localStorage.setItem(BREAK_INTERVAL_STORAGE_KEY, String(breakIntervalMin));
    } catch {
      // ignore quota
    }
  }, [breakIntervalMin]);

  // Real-time screen-time countdown + Session Break Timer (pauses on intro/profile setup, in Parent Insights, or once time is up)
  useEffect(() => {
    if (entryStage !== 'app' || section === 'parent' || isTimeUp) return;
    const interval = window.setInterval(() => {
      setChildren((prev) =>
        prev.map((c) => {
          if (c.id !== activeChild.id) return c;
          const nextSec = c.stats.screenSecondsToday + 1;
          // Every 15 seconds while overdue on meal schedule, gently lower pet hunger so child remembers to feed
          const overdue = Date.now() > c.pet.nextMealDueAt;
          const nextHunger =
            overdue && nextSec % 15 === 0 ? Math.max(10, c.pet.hunger - 2) : c.pet.hunger;
          return {
            ...c,
            pet: nextHunger !== c.pet.hunger ? { ...c.pet, hunger: nextHunger } : c.pet,
            stats: {
              ...c.stats,
              screenSecondsToday: nextSec,
            },
          };
        })
      );
      if (!breakPaused && !showBreakReminder) {
        setBreakSecondsElapsed((prev) => {
          const next = prev + 1;
          if (next >= breakIntervalMin * 60) {
            setShowBreakReminder(true);
            return breakIntervalMin * 60;
          }
          return next;
        });
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [entryStage, activeChild.id, section, isTimeUp, breakPaused, showBreakReminder, breakIntervalMin]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setGlobalMuted(next);
  };

  const updateActiveChild = (updater: (child: ChildProfile) => ChildProfile) => {
    setChildren((prev) => prev.map((c) => (c.id === activeChild.id ? updater(c) : c)));
  };

  const handleAwardStars = (
    stars: number,
    category?: keyof ChildProfile['stats']['activityCounts']
  ) => {
    updateActiveChild((c) => ({
      ...c,
      stats: {
        ...c.stats,
        stars: c.stats.stars + stars,
        activityCounts: category
          ? {
              ...c.stats.activityCounts,
              [category]: (c.stats.activityCounts[category] || 0) + 1,
            }
          : c.stats.activityCounts,
      },
    }));
  };

  const handleHighScore = (
    game: 'canvasTap' | 'matching' | 'puzzle' | 'voice' | 'math' | 'writing',
    tier: AgeTierId,
    score: number
  ) => {
    updateActiveChild((c) => {
      const current = c.stats.highScores[game]?.[tier] || 0;
      if (score <= current) return c;
      return {
        ...c,
        stats: {
          ...c.stats,
          highScores: {
            ...c.stats.highScores,
            [game]: {
              ...(c.stats.highScores[game] || { '1-2': 0, '3-4': 0, '5-6': 0 }),
              [tier]: score,
            },
          },
        },
      };
    });
  };

  const handleWordMastered = (wordId: string) => {
    updateActiveChild((c) => {
      if (c.stats.wordsMastered.includes(wordId)) return c;
      return {
        ...c,
        stats: {
          ...c.stats,
          wordsMastered: [...c.stats.wordsMastered, wordId],
        },
      };
    });
  };

  const handleUnlockBadge = (badgeId: string) => {
    updateActiveChild((c) => {
      if (c.stats.unlockedBadges.includes(badgeId)) return c;
      return {
        ...c,
        stats: {
          ...c.stats,
          unlockedBadges: [...c.stats.unlockedBadges, badgeId],
        },
      };
    });
  };

  const handleUpdatePet = (nextPet: PetState) => {
    updateActiveChild((c) => ({ ...c, pet: nextPet }));
  };

  const handleRenameChild = (newName: string) => {
    const clean = newName.trim();
    if (!clean) return;
    updateActiveChild((c) => ({ ...c, name: clean }));
  };

  const handleCreateChild = ({
    name,
    age,
    ageTier,
    avatar,
    petId,
  }: ProfileModalSavePayload) => {
    const tierMeta = AGE_TIERS.find((t) => t.id === ageTier);
    const petMeta = PET_CATALOG[petId] || PET_CATALOG.mochi;
    const newId = `child-${Date.now()}`;
    const newChild: ChildProfile = {
      id: newId,
      name,
      age,
      ageTier,
      avatar,
      pet: {
        petId: petMeta.petId,
        name: petMeta.name,
        species: petMeta.species,
        hunger: 85,
        hydration: 85,
        happiness: 90,
        energy: 85,
        cleanliness: 90,
        lastFedMeal: 'Not fed yet',
        scheduleCompleted: [],
        outfit: 'none',
        outfitColor: avatar.shirtColor,
        hat: 'none',
        environment: 'meadow',
        decorations: [],
        nextMealDueAt: Date.now() + 5 * 60 * 1000,
        feedingIntervalMin: 5,
      },
      stats: {
        stars: 0,
        wordsMastered: [],
        highScores: {
          canvasTap: { '1-2': 0, '3-4': 0, '5-6': 0 },
          matching: { '1-2': 0, '3-4': 0, '5-6': 0 },
          puzzle: { '1-2': 0, '3-4': 0, '5-6': 0 },
          voice: { '1-2': 0, '3-4': 0, '5-6': 0 },
          math: { '1-2': 0, '3-4': 0, '5-6': 0 },
          writing: { '1-2': 0, '3-4': 0, '5-6': 0 },
        },
        unlockedBadges: [],
        streakDays: 1,
        screenSecondsToday: 0,
        dailyLimitMinutes: tierMeta ? tierMeta.singaporeLimitMin : 15,
        activityCounts: {
          english: 0,
          chinese: 0,
          numbers: 0,
          voice: 0,
          exercise: 0,
          art: 0,
          explore: 0,
          math: 0,
          writing: 0,
        },
      },
    };
    setChildren((prev) => [...prev, newChild]);
    setActiveChildId(newId);
  };

  const handleDeleteChild = (childId: string) => {
    setChildren((prev) => {
      if (prev.length <= 1) return prev;
      const remaining = prev.filter((c) => c.id !== childId);
      if (activeChildId === childId && remaining[0]) {
        setActiveChildId(remaining[0].id);
      }
      return remaining;
    });
    mediaDb.deleteChildMedia(childId).catch(() => {});
  };

  const hasReachedHpbCap =
    activeChild.stats.dailyLimitMinutes >= MAX_HPB_DAILY_MINUTES ||
    activeChild.stats.screenSecondsToday >= MAX_HPB_DAILY_MINUTES * 60;

  const handleParentUnlockExtraTime = (e: React.FormEvent) => {
    e.preventDefault();
    if (hasReachedHpbCap) {
      setParentGateError(
        `Daily ${MAX_HPB_DAILY_MINUTES}-minute Singapore HPB limit reached (under 1 hour/day).`
      );
      return;
    }
    const trimmed = parentAnswer.trim();
    const numericMatch =
      trimmed !== '' &&
      Number.isFinite(Number(trimmed)) &&
      Number(trimmed) === Number(parentGate.answer);
    if (!numericMatch) {
      setParentGateError(`Not quite — try solving ${parentGate.prompt} again.`);
      return;
    }
    setParentGateError('');
    setParentAnswer('');
    setParentGate((prev) => pickRandomParentGate(prev.prompt));
    updateActiveChild((c) => {
      const minLimitForFiveExtra = Math.ceil((c.stats.screenSecondsToday + 300) / 60);
      const nextLimit = Math.min(
        MAX_HPB_DAILY_MINUTES,
        Math.max(c.stats.dailyLimitMinutes + 5, minLimitForFiveExtra)
      );
      return {
        ...c,
        stats: {
          ...c.stats,
          dailyLimitMinutes: nextLimit,
        },
      };
    });
  };

  const formatClock = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const navLinks: { id: MainSection; label: string }[] = [
    { id: 'learn', label: 'Words & Math' },
    { id: 'songs', label: 'Songs' },
    { id: 'stretch', label: 'Dance & Stretch' },
    { id: 'explore', label: 'Explore around you' },
    { id: 'pets', label: 'Play with your pet' },
    { id: 'studio', label: 'Create your own story' },
  ];

  // Allow Stretch Break & Parent Insights even when screen time limit is reached
  const showTimeLockOverlay = isTimeUp && section !== 'parent' && section !== 'stretch';

  if (entryStage === 'intro') {
    return (
      <>
        <IntroLandingPage
          existingChildren={children}
          activeChild={activeChild}
          onStartCreateProfile={() => setEntryStage('profileSetup')}
          onSelectChildAndPlay={(childId) => {
            setActiveChildId(childId);
            setSection('learn');
            setEntryStage('app');
          }}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (entryStage === 'profileSetup') {
    return (
      <>
        <ProfileSetupPage
          existingChildren={children}
          initialLang={gameLang}
          onBackToIntro={() => setEntryStage('intro')}
          onCreateProfileAndStart={(payload, preferredLang) => {
            setGameLang(preferredLang);
            handleCreateChild(payload);
            setSection('learn');
            setEntryStage('app');
          }}
          onSelectExistingChild={(childId, preferredLang) => {
            setGameLang(preferredLang);
            setActiveChildId(childId);
            setSection('learn');
            setEntryStage('app');
          }}
        />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#FDF9F0] text-[#2B241D] flex flex-col">
      {/* 3-Zone Top Bar */}
      <header className="border-b border-[#E8DFD1] bg-[#FDF9F0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 lg:gap-8">
          <button
            type="button"
            onClick={() => setSection('learn')}
            className="font-display text-lg font-bold tracking-tight text-[#2B241D] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Little Sprout
          </button>

          <nav className="hidden md:flex items-center gap-3.5 lg:gap-6 text-xs lg:text-sm font-medium text-[#5C5045]">
            {navLinks.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => setSection(link.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  section === link.id
                    ? 'text-[#2B241D] font-semibold underline decoration-[#E07A5F] decoration-2 underline-offset-4'
                    : 'hover:text-[#2B241D]'
                }`}
              >
                {link.label}
              </button>
            ))}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setSection(section === 'parent' ? 'learn' : 'parent')}
              className={`px-4 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'parent'
                  ? 'bg-[#2B241D] text-white'
                  : 'bg-[#3D7A5A] hover:bg-[#316348] text-white'
              }`}
            >
              {section === 'parent' ? 'Kid Mode' : 'Parent Insights'}
            </button>
          </div>
        </div>

        <div className="md:hidden border-t border-[#EFE6D7] px-3 py-2 flex items-center gap-2 overflow-x-auto">
          {navLinks.map((link) => (
            <button
              key={link.id}
              type="button"
              onClick={() => setSection(link.id)}
              className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                section === link.id
                  ? 'bg-[#2B241D] text-white'
                  : 'bg-[#F7F1E5] text-[#5C5045]'
              }`}
            >
              {link.label}
            </button>
          ))}
        </div>
      </header>

      {/* Workspace Toolbar: Child Switcher, Live Play Time Countdown & Mute Toggle */}
      <div className="border-b border-[#EFE6D7] bg-[#FAF4E8]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {children.map((child) => (
              <button
                key={child.id}
                type="button"
                onClick={() => setActiveChildId(child.id)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 min-h-[40px] rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  child.id === activeChild.id
                    ? 'bg-white border-[#3D7A5A] text-[#2B241D] shadow-sm'
                    : 'bg-transparent border-transparent text-[#6E6155] hover:bg-white/60'
                }`}
              >
                <AvatarSvg avatar={child.avatar} size={28} />
                <span>{child.name}</span>
                <span className="text-[#7A6D61] font-normal">· Age {child.age}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => setEntryStage('intro')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-[#DDD1BE] bg-white hover:bg-[#F7F1E5] text-xs font-medium text-[#2B241D] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5 text-[#3D7A5A]" />
              Introduction
            </button>

            <button
              type="button"
              onClick={() => setProfileModalMode('edit')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-[#DDD1BE] bg-white hover:bg-[#F7F1E5] text-xs font-medium text-[#2B241D] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserCog className="w-3.5 h-3.5 text-[#E07A5F]" />
              Avatar
            </button>

            <button
              type="button"
              onClick={() => setEntryStage('profileSetup')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-[#3D7A5A] bg-[#3D7A5A] hover:bg-[#316348] text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              New Profile
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs text-[#5C5045] tabular-nums">
              <Clock className={`w-3.5 h-3.5 ${remainingSeconds < 60 ? 'text-[#E07A5F]' : 'text-[#3D7A5A]'}`} />
              <span>
                <strong className="font-mono text-[#2B241D]">{formatClock(remainingSeconds)}</strong> left
                <span className="text-[#7A6D61] ml-1">({activeChild.stats.dailyLimitMinutes}m limit)</span>
              </span>
              <span aria-hidden="true">·</span>
              <strong className="font-mono text-[#D97706]">{activeChild.stats.stars} stars</strong>
            </div>

            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-[#E8DFD1] text-xs text-[#5C5045] tabular-nums">
              <Coffee className="w-3.5 h-3.5 text-[#E07A5F]" />
              <span>
                Break{' '}
                <strong className="font-mono text-[#2B241D]">
                  {formatClock(Math.max(0, breakIntervalMin * 60 - breakSecondsElapsed))}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setBreakPaused((p) => !p)}
                aria-label={breakPaused ? 'Resume break timer' : 'Pause break timer'}
                className="p-1 rounded-md hover:bg-[#F7F1E5] text-[#5C5045] cursor-pointer"
              >
                {breakPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setBreakSecondsElapsed(0);
                  setShowBreakReminder(false);
                }}
                aria-label="Reset break timer"
                className="p-1 rounded-md hover:bg-[#F7F1E5] text-[#5C5045] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>

            <PWAInstallButton />

            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                muted
                  ? 'bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]'
                  : 'bg-white border-[#DDD1BE] text-[#2B241D]'
              }`}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-[#3D7A5A]" />}
              {muted ? 'Muted' : 'Sound On'}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6 relative">
        {showTimeLockOverlay ? (
          <div className="bg-white border border-[#E8DFD1] rounded-2xl p-6 sm:p-10 max-w-xl mx-auto text-center space-y-4 my-6">
            <div className="w-14 h-14 rounded-2xl bg-[#FFF4E5] border border-[#F2D18A] flex items-center justify-center mx-auto">
              <Lock className="w-7 h-7 text-[#D97706]" />
            </div>
            <h2 className="text-2xl font-bold text-[#2B241D]">
              Play Time Finished for Today, {activeChild.name}!
            </h2>
            <p className="text-sm text-[#5C5045] leading-relaxed">
              You completed your {activeChild.stats.dailyLimitMinutes}-minute daily session (aligned with Singapore healthy screen-time guidelines). Time to rest your eyes, stretch your body, or play with wooden blocks!
            </p>

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSection('stretch')}
                className="px-4 py-2.5 min-h-[42px] rounded-xl bg-[#3D7A5A] hover:bg-[#316348] text-white text-sm font-semibold cursor-pointer"
              >
                Do Off-Screen Stretch Break
              </button>
              <button
                type="button"
                onClick={() => setSection('parent')}
                className="px-4 py-2.5 min-h-[42px] rounded-xl border border-[#DDD1BE] bg-[#FDF9F0] text-sm font-semibold text-[#2B241D] cursor-pointer"
              >
                Open Parent Insights
              </button>
            </div>

            {hasReachedHpbCap ? (
              <div className="pt-5 mt-5 border-t border-[#EFE6D7] space-y-1.5">
                <p className="text-xs font-semibold text-[#9A3412]">
                  Daily {MAX_HPB_DAILY_MINUTES}-minute Singapore HPB limit reached (strictly under 1 hour/day).
                </p>
                <p className="text-xs text-[#6E6155]">
                  No more extensions today — enjoy off-screen stretch play, wooden blocks, or storybooks!
                </p>
              </div>
            ) : (
              <form onSubmit={handleParentUnlockExtraTime} className="pt-5 mt-5 border-t border-[#EFE6D7] space-y-2.5">
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-[#7A6D61]">
                  <span>Parent Check to Grant +5 Extra Minutes (max {MAX_HPB_DAILY_MINUTES} minutes/day): What is {parentGate.prompt}?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setParentGate((prev) => pickRandomParentGate(prev.prompt));
                      setParentAnswer('');
                      setParentGateError('');
                    }}
                    className="text-[#3D7A5A] underline cursor-pointer"
                  >
                    New question
                  </button>
                </div>
                <div className="flex justify-center gap-2">
                  <input
                    type="number"
                    value={parentAnswer}
                    onChange={(e) => setParentAnswer(e.target.value)}
                    placeholder="Answer"
                    className="w-28 px-3 py-2 rounded-xl border border-[#DDD1BE] bg-[#FDF9F0] text-sm text-center font-mono"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#2B241D] text-white text-xs font-semibold cursor-pointer"
                  >
                    Unlock +5 Minutes
                  </button>
                </div>
                {parentGateError && <p className="text-xs text-[#B91C1C]">{parentGateError}</p>}
              </form>
            )}
          </div>
        ) : (
          <>
            {section === 'learn' && (
              <div className="bg-white border border-[#E8DFD1] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
                <div className="lg:col-span-7 p-5 sm:p-7 flex flex-col justify-center">
                  <p className="text-xs font-medium text-[#3D7A5A]">
                    {gameLang === 'zh'
                      ? `${tierInfo.nameZh}（${tierInfo.agesLabelZh}）· 中文识字、拼音与数学`
                      : `${tierInfo.name} Level (${tierInfo.agesLabel}) · English, 中文 & Math`}
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-bold text-[#2B241D] mt-1.5 text-balance">
                    {gameLang === 'zh'
                      ? `给 ${activeChild.name} 的温馨中文趣味游戏`
                      : `Cozy bilingual play for ${activeChild.name}`}
                  </h1>
                  <p className="text-sm text-[#5C5045] mt-2 max-w-xl leading-relaxed">
                    {gameLang === 'zh'
                      ? '点一点互动汉字与拼音泡泡、在田字格里学写字、玩中文数字加减与配对游戏，在健康的每日时长里快乐成长。'
                      : 'Tap interactive 2D word bubbles, explore age-matched math puzzles, hear phonics broken down step-by-step, and practice gently within healthy daily limits.'}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 mt-4">
                    <button
                      type="button"
                      onClick={() => setSection('explore')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#3D7A5A] hover:bg-[#316348] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                      {gameLang === 'zh' ? '探索身边物品' : 'Explore Around Home'}
                    </button>
                  </div>
                </div>
                <div className="lg:col-span-5 min-h-[200px]">
                  <img
                    src="/src/assets/images/hero_nursery_playroom_1796442893030.jpg"
                    alt={
                      gameLang === 'zh'
                        ? '放着木头积木和毛绒小兔的温馨儿童游戏角'
                        : 'Warm cozy playroom with wooden blocks and plush bunny'
                    }
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            )}

            {section === 'learn' && (
              <LearningGamesHub
                activeChild={activeChild}
                allChildren={children}
                gameLang={gameLang}
                onChangeGameLang={setGameLang}
                onAwardStars={(stars, cat) => handleAwardStars(stars, cat)}
                onHighScore={handleHighScore}
                onWordMastered={handleWordMastered}
                onUnlockBadge={handleUnlockBadge}
                onRenameChild={handleRenameChild}
              />
            )}

            {section === 'songs' && (
              <SongsAndStoriesView
                activeChild={activeChild}
                onAwardStars={(stars) => handleAwardStars(stars, 'english')}
              />
            )}

            {section === 'stretch' && (
              <StretchAndMoveView
                activeChild={activeChild}
                onStretchCompleted={() => {
                  handleAwardStars(3, 'exercise');
                  handleUnlockBadge('badge-mover');
                }}
              />
            )}

            {section === 'explore' && (
              <PhotoExplorerView
                activeChild={activeChild}
                onDiscoverySaved={() => handleAwardStars(3, 'explore')}
              />
            )}

            {section === 'pets' && (
              <VirtualPetView
                activeChild={activeChild}
                onUpdatePet={handleUpdatePet}
                onUnlockPetBadge={() => handleUnlockBadge('badge-pet-pal')}
              />
            )}

            {section === 'studio' && (
              <StoryAndArtStudioView
                activeChild={activeChild}
                onCreated={(kind) => {
                  handleAwardStars(3, 'art');
                  handleUnlockBadge('badge-artist');
                  if (kind === 'story') handleUnlockBadge('badge-first-word');
                }}
              />
            )}

            {section === 'parent' && (
              <ParentDashboardView
                activeChild={activeChild}
                allChildren={children}
                onSelectChild={(id) => setActiveChildId(id)}
                onUpdateDailyLimit={(minutes) => {
                  updateActiveChild((c) => ({
                    ...c,
                    stats: {
                      ...c.stats,
                      dailyLimitMinutes: Math.min(MAX_HPB_DAILY_MINUTES, Math.max(1, minutes)),
                    },
                  }));
                }}
                onResetScreenTimer={() => {
                  updateActiveChild((c) => ({
                    ...c,
                    stats: { ...c.stats, screenSecondsToday: 0 },
                  }));
                }}
                onCreateProfile={() => setProfileModalMode('create')}
                onEditProfile={() => setProfileModalMode('edit')}
                onRenameChild={handleRenameChild}
                breakIntervalMin={breakIntervalMin}
                breakSecondsElapsed={breakSecondsElapsed}
                breakPaused={breakPaused}
                onChangeBreakInterval={(min) => {
                  setBreakIntervalMin(min);
                  setBreakSecondsElapsed(0);
                  setShowBreakReminder(false);
                }}
                onToggleBreakPause={() => setBreakPaused((p) => !p)}
                onResetBreakTimer={() => {
                  setBreakSecondsElapsed(0);
                  setShowBreakReminder(false);
                }}
              />
            )}
          </>
        )}
      </main>

      <footer className="border-t border-[#EFE6D7] bg-[#FAF4E8] py-4 mt-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-2 text-xs text-[#7A6D61]">
          <span>Little Sprout Studio · Mindful Bilingual Play for Ages 1–6</span>
          <span>Designed with gentle Singapore screen-time habits in mind</span>
        </div>
      </footer>

      {showBreakReminder && (
        <div className="fixed inset-0 z-50 bg-[#2B241D]/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E8DFD1] rounded-2xl p-6 max-w-md w-full shadow-xl text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#FFF4E5] border border-[#F2D18A] flex items-center justify-center mx-auto">
              <Coffee className="w-6 h-6 text-[#D97706]" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#2B241D]">
                Eye & Stretch Break · 休息一下眼睛
              </h3>
              <p className="text-xs text-[#5C5045] mt-1.5 leading-relaxed">
                {activeChild.name} has played for {breakIntervalMin} minutes! Look at something far away for 20 seconds, blink gently, or do a quick stretch.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowBreakReminder(false);
                  setBreakSecondsElapsed(0);
                  setSection('stretch');
                }}
                className="px-4 py-2.5 min-h-[42px] rounded-xl bg-[#3D7A5A] hover:bg-[#316348] text-white text-xs font-semibold cursor-pointer"
              >
                Take Stretch Break
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowBreakReminder(false);
                  setBreakSecondsElapsed(0);
                }}
                className="px-4 py-2.5 min-h-[42px] rounded-xl border border-[#DDD1BE] bg-[#FDF9F0] text-[#2B241D] text-xs font-semibold cursor-pointer"
              >
                Continue Playing
              </button>
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />

      {profileModalMode && (
        <AvatarCustomizerModal
          mode={profileModalMode}
          child={profileModalMode === 'edit' ? activeChild : undefined}
          canDelete={children.length > 1}
          onClose={() => setProfileModalMode(null)}
          onDelete={() => handleDeleteChild(activeChild.id)}
          onSave={(payload) => {
            if (profileModalMode === 'create') {
              handleCreateChild(payload);
              return;
            }
            const tierMeta = AGE_TIERS.find((t) => t.id === payload.ageTier);
            updateActiveChild((c) => ({
              ...c,
              name: payload.name,
              age: payload.age,
              ageTier: payload.ageTier,
              avatar: payload.avatar,
              stats: {
                ...c.stats,
                dailyLimitMinutes: tierMeta ? tierMeta.singaporeLimitMin : c.stats.dailyLimitMinutes,
              },
            }));
          }}
        />
      )}
    </div>
  );
}
