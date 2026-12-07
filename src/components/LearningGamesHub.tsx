import React, { useEffect, useMemo, useState } from 'react';
import { AgeTierId, ChildProfile, GameLanguage, WordEntry, WordThemeId } from '../types';
import {
  AGE_TIERS,
  CURRICULUM_WORDS,
  FRIENDLY_CLASSMATES,
  REWARD_BADGES,
  WORD_THEMES,
} from '../data/curriculum';
import { WordCanvasGame } from './WordCanvasGame';
import { VoicePracticePanel } from './VoicePracticePanel';
import { MathCanvasGame } from './MathCanvasGame';
import { ShapeSorterGame } from './ShapeSorterGame';
import { WritingPracticeGame } from './WritingPracticeGame';
import { AddCustomWordModal } from './AddCustomWordModal';
import { AvatarSvg } from './AvatarSvg';
import { playPopSound, playSuccessChime, speakText, speakTeacher } from '../utils/audio';
import { getChinesePuzzlePieces } from '../utils/chineseGame';
import {
  Award,
  Check,
  Languages,
  Pencil,
  Plus,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trash2,
  Trophy,
  Volume2,
  X,
} from 'lucide-react';

const CUSTOM_WORDS_KEY = 'little-sprout-custom-words-v1';
const WORDS_PER_PLAY = 10;

function hashString(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h * 31 + input.charCodeAt(i)) >>> 0;
  }
  return h;
}

function seededShuffle<T>(arr: T[], seed: number): T[] {
  const copy = [...arr];
  let s = (seed >>> 0) || 1;
  for (let i = copy.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface LearningGamesHubProps {
  activeChild: ChildProfile;
  allChildren: ChildProfile[];
  gameLang: GameLanguage;
  onChangeGameLang: (lang: GameLanguage) => void;
  onRenameChild?: (newName: string) => void;
  onAwardStars: (stars: number, category: 'english' | 'chinese' | 'numbers' | 'voice' | 'math' | 'writing') => void;
  onHighScore: (game: 'canvasTap' | 'matching' | 'puzzle' | 'voice' | 'math' | 'writing', tier: AgeTierId, score: number) => void;
  onWordMastered: (wordId: string) => void;
  onUnlockBadge: (badgeId: string) => void;
}

type GameMode = 'canvas' | 'writing' | 'math' | 'matching' | 'puzzle' | 'rewards';

interface MatchCard {
  key: string;
  wordId: string;
  kind: 'visual' | 'word';
  label: string;
  sub: string;
  spoken: string;
  spokenLang: 'en-US' | 'zh-CN';
}

function fisherYatesShuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const LearningGamesHub: React.FC<LearningGamesHubProps> = ({
  activeChild,
  allChildren,
  gameLang,
  onChangeGameLang,
  onRenameChild,
  onAwardStars,
  onHighScore,
  onWordMastered,
  onUnlockBadge,
}) => {
  const isZh = gameLang === 'zh';

  const [selectedTier, setSelectedTier] = useState<AgeTierId>(activeChild.ageTier);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'english' | 'chinese' | 'number'>('all');
  const [themeFilter, setThemeFilter] = useState<'all' | WordThemeId>('all');
  const [gameMode, setGameMode] = useState<GameMode>('canvas');
  const [selectedWordId, setSelectedWordId] = useState<string | null>(null);
  const [showAddWordModal, setShowAddWordModal] = useState(false);

  // Inline pencil edit state for Friendly Star Board
  const [editingBoardName, setEditingBoardName] = useState(false);
  const [boardNameDraft, setBoardNameDraft] = useState(activeChild.name);

  // Mom's custom word cards persisted locally
  const [customWords, setCustomWords] = useState<WordEntry[]>(() => {
    try {
      const saved = localStorage.getItem(CUSTOM_WORDS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_WORDS_KEY, JSON.stringify(customWords));
    } catch {
      // ignore
    }
  }, [customWords]);

  // Matching game state (anti-spam guided & memory modes)
  const [matchingStyle, setMatchingStyle] = useState<'guided' | 'memory'>(
    activeChild.ageTier === '1-2' ? 'guided' : 'memory'
  );
  const [deckSeed, setDeckSeed] = useState(1);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [flippedKeys, setFlippedKeys] = useState<string[]>([]);
  const [matchingLocked, setMatchingLocked] = useState(false);
  const [matchingScore, setMatchingScore] = useState(0);
  const [matchAttempts, setMatchAttempts] = useState(0);
  const [consecutiveMisses, setConsecutiveMisses] = useState(0);
  const [matchCoachMsg, setMatchCoachMsg] = useState('');

  // Drag & Drop Puzzle state
  const [puzzleSlots, setPuzzleSlots] = useState<(string | null)[]>([]);
  const [puzzlePool, setPuzzlePool] = useState<{ id: string; text: string }[]>([]);
  const [puzzleScore, setPuzzleScore] = useState(0);
  const [puzzleComplete, setPuzzleComplete] = useState(false);

  const allWordsPool = useMemo(() => [...customWords, ...CURRICULUM_WORDS], [customWords]);

  const filteredWords = useMemo(() => {
    return allWordsPool.filter((w) => {
      if (w.ageTier !== selectedTier) return false;
      if (categoryFilter !== 'all' && w.category !== categoryFilter) return false;
      if (themeFilter === 'mom') return w.isCustom || w.theme === 'mom';
      // Singapore Pack only appears when its own pack is chosen, never in the default 10 words
      if (themeFilter === 'all' && w.theme === 'sg') return false;
      if (themeFilter !== 'all' && w.theme !== themeFilter) return false;
      return true;
    });
  }, [allWordsPool, selectedTier, categoryFilter, themeFilter]);

  // Fresh batch seed so Words churns a new set of 10 words every play & filter switch
  const [wordBatchSeed, setWordBatchSeed] = useState<number>(() => Math.floor(Math.random() * 100000));

  const displayedWords = useMemo(() => {
    if (filteredWords.length === 0) return [];
    const custom = filteredWords.filter((w) => w.isCustom);
    const nonCustom = filteredWords.filter((w) => !w.isCustom);
    const unmastered = seededShuffle(
      nonCustom.filter((w) => !activeChild.stats.wordsMastered.includes(w.id)),
      wordBatchSeed + hashString(`${activeChild.id}:${selectedTier}:${categoryFilter}:${themeFilter}`)
    );
    const mastered = seededShuffle(
      nonCustom.filter((w) => activeChild.stats.wordsMastered.includes(w.id)),
      wordBatchSeed + 7919
    );
    return [...custom, ...unmastered, ...mastered].slice(0, WORDS_PER_PLAY);
  }, [filteredWords, activeChild.id, activeChild.stats.wordsMastered, selectedTier, categoryFilter, themeFilter, wordBatchSeed]);

  // Daily/play rotation: fresh unpracticed word from the current 10-word batch
  const dailyWordId = useMemo(() => {
    if (displayedWords.length === 0) return null;
    const todayKey = new Date().toISOString().slice(0, 10);
    const unmastered = displayedWords.filter(
      (w) => !activeChild.stats.wordsMastered.includes(w.id)
    );
    const pool = unmastered.length > 0 ? unmastered : displayedWords;
    const idx =
      (hashString(`${todayKey}:${activeChild.id}:${selectedTier}`) + wordBatchSeed) %
      pool.length;
    return pool[idx]?.id || displayedWords[0].id;
  }, [displayedWords, activeChild.id, activeChild.stats.wordsMastered, selectedTier, wordBatchSeed]);

  // Keep age tier & daily word synced when switching between children
  useEffect(() => {
    setSelectedTier(activeChild.ageTier);
    setMatchingStyle(activeChild.ageTier === '1-2' ? 'guided' : 'memory');
    setSelectedWordId(null);
    setWordBatchSeed((s) => s + 1);
    setEditingBoardName(false);
    setBoardNameDraft(activeChild.name);
    setMatchedIds([]);
    setFlippedKeys([]);
    setMatchAttempts(0);
    setConsecutiveMisses(0);
    setMatchCoachMsg('');
    setDeckSeed((s) => s + 1);
  }, [activeChild.id, activeChild.ageTier, activeChild.name]);

  const currentWord: WordEntry =
    displayedWords.find((w) => w.id === selectedWordId) ||
    displayedWords.find((w) => w.id === dailyWordId) ||
    displayedWords[0] ||
    filteredWords[0] ||
    CURRICULUM_WORDS[0];
  const tierInfo = AGE_TIERS.find((t) => t.id === selectedTier) || AGE_TIERS[0];

  const currentWordIndex = Math.max(0, displayedWords.findIndex((w) => w.id === currentWord.id));
  const handleNextWord = () => {
    if (displayedWords.length === 0) return;
    const nextIdx = (currentWordIndex + 1) % displayedWords.length;
    if (nextIdx === 0) {
      // Completed all 10 words in this session! Celebrate and churn next 10!
      setWordBatchSeed((s) => s + 1);
      setSelectedWordId(null);
      playSuccessChime();
    } else {
      playPopSound();
      const nextWord = displayedWords[nextIdx];
      setSelectedWordId(nextWord.id);
      speakText(isZh ? nextWord.chinese : nextWord.english.toLowerCase(), isZh ? 'zh-CN' : 'en-US');
    }
  };

  const matchingWords = useMemo(() => {
    const tierWords = allWordsPool.filter((w) => w.ageTier === selectedTier);
    const pairCount = selectedTier === '1-2' ? 3 : selectedTier === '3-4' ? 4 : 6;
    const unmastered = fisherYatesShuffle(
      tierWords.filter((w) => !activeChild.stats.wordsMastered.includes(w.id))
    );
    const mastered = fisherYatesShuffle(
      tierWords.filter((w) => activeChild.stats.wordsMastered.includes(w.id))
    );
    return [...unmastered, ...mastered].slice(0, pairCount);
  }, [allWordsPool, selectedTier, deckSeed, activeChild.stats.wordsMastered]);

  const matchingDeck: MatchCard[] = useMemo(() => {
    const cards: MatchCard[] = [];
    matchingWords.forEach((w) => {
      if (isZh) {
        cards.push({
          key: `${w.id}-v`,
          wordId: w.id,
          kind: 'visual',
          label: w.emoji,
          sub: w.english,
          spoken: w.chinese,
          spokenLang: 'zh-CN',
        });
        cards.push({
          key: `${w.id}-w`,
          wordId: w.id,
          kind: 'word',
          label: w.chinese,
          sub: w.pinyin,
          spoken: w.chinese,
          spokenLang: 'zh-CN',
        });
      } else {
        cards.push({
          key: `${w.id}-v`,
          wordId: w.id,
          kind: 'visual',
          label: w.emoji,
          sub: w.chinese,
          spoken: w.chinese,
          spokenLang: 'zh-CN',
        });
        cards.push({
          key: `${w.id}-w`,
          wordId: w.id,
          kind: 'word',
          label: w.english,
          sub: w.phonicsParts.join('-'),
          spoken: w.english.toLowerCase(),
          spokenLang: 'en-US',
        });
      }
    });
    return fisherYatesShuffle(cards);
  }, [matchingWords, deckSeed, isZh]);

  // For Guided Listen & Match mode, pick the next unmatched target word intentionally
  const guidedTargetWord = useMemo(() => {
    return matchingWords.find((w) => !matchedIds.includes(w.id)) || null;
  }, [matchingWords, matchedIds]);

  const resetMatchingRound = () => {
    setMatchedIds([]);
    setFlippedKeys([]);
    setMatchingLocked(false);
    setMatchingScore(0);
    setMatchAttempts(0);
    setConsecutiveMisses(0);
    setMatchCoachMsg('');
    setDeckSeed((s) => s + 1);
  };

  const getPuzzleExpectedParts = (w: WordEntry): string[] => {
    if (isZh) {
      return getChinesePuzzlePieces(w);
    }
    return selectedTier === '5-6' ? w.english.split('') : w.phonicsParts;
  };

  const initPuzzleForWord = (w: WordEntry) => {
    const pieces = isZh
      ? getChinesePuzzlePieces(w)
      : selectedTier === '5-6'
      ? w.english.split('')
      : w.phonicsParts;
    setPuzzleSlots(Array(pieces.length).fill(null));
    const shuffled = fisherYatesShuffle(
      pieces.map((text, idx) => ({ id: `${w.id}-${idx}-${text}`, text }))
    );
    setPuzzlePool(shuffled);
    setPuzzleComplete(false);
  };

  useEffect(() => {
    initPuzzleForWord(currentWord);
  }, [currentWord.id, selectedTier, gameLang]);

  const handleMatchCardClick = (card: MatchCard) => {
    if (matchingLocked || matchedIds.includes(card.wordId) || flippedKeys.includes(card.key)) return;

    // Guided mode: child must select BOTH cards belonging to the announced target word
    if (matchingStyle === 'guided' && guidedTargetWord) {
      if (card.wordId !== guidedTargetWord.id) {
        setMatchAttempts((a) => a + 1);
        setConsecutiveMisses((m) => m + 1);
        const tappedWord = allWordsPool.find((w) => w.id === card.wordId);
        const msg = isZh
          ? tappedWord
            ? `这是“${tappedWord.chinese}（${tappedWord.pinyin}）”，再听一听，找找“${guidedTargetWord.chinese}”在哪里！`
            : `再试试看！找找“${guidedTargetWord.chinese}”。`
          : tappedWord
          ? `That is ${tappedWord.english.toLowerCase()} (${tappedWord.chinese}). Listen and find ${guidedTargetWord.english.toLowerCase()} (${guidedTargetWord.chinese})!`
          : `Try again! Find ${guidedTargetWord.english.toLowerCase()}.`;
        setMatchCoachMsg(msg);
        speakText(msg, isZh ? 'zh-CN' : 'en-US', { rate: 0.88 });
        return;
      }

      playPopSound();
      speakText(card.spoken, card.spokenLang, { rate: 0.88 });
      const nextFlipped = [...flippedKeys, card.key];
      setFlippedKeys(nextFlipped);

      if (nextFlipped.length === 2) {
        setMatchAttempts((a) => a + 1);
        setConsecutiveMisses(0);
        setMatchingLocked(true);
        setTimeout(() => {
          playSuccessChime();
          const nextMatched = [...matchedIds, guidedTargetWord.id];
          setMatchedIds(nextMatched);
          setFlippedKeys([]);
          setMatchingLocked(false);
          const nextScore = matchingScore + 25;
          setMatchingScore(nextScore);
          setMatchCoachMsg(
            isZh
              ? `太棒啦！配对成功：${guidedTargetWord.chinese}（${guidedTargetWord.pinyin}）· ${guidedTargetWord.english}！`
              : `Great! You matched ${guidedTargetWord.english} · ${guidedTargetWord.chinese}!`
          );
          onHighScore('matching', selectedTier, nextScore);
          onAwardStars(2, isZh ? 'chinese' : 'english');
          onWordMastered(guidedTargetWord.id);
        }, 380);
      }
      return;
    }

    // Memory mode: turn-locked so random rapid clicking is prevented & misses teach
    if (flippedKeys.length >= 2) return;
    playPopSound();
    speakText(card.spoken, card.spokenLang, { rate: 0.9 });
    const nextFlipped = [...flippedKeys, card.key];
    setFlippedKeys(nextFlipped);

    if (nextFlipped.length === 2) {
      setMatchingLocked(true);
      setMatchAttempts((a) => a + 1);
      const firstCard = matchingDeck.find((c) => c.key === nextFlipped[0]);
      const secondCard = matchingDeck.find((c) => c.key === nextFlipped[1]);

      if (firstCard && secondCard && firstCard.wordId === secondCard.wordId) {
        setTimeout(() => {
          playSuccessChime();
          const wordObj = allWordsPool.find((w) => w.id === firstCard.wordId);
          const nextMatched = [...matchedIds, firstCard.wordId];
          setMatchedIds(nextMatched);
          setFlippedKeys([]);
          setMatchingLocked(false);
          setConsecutiveMisses(0);

          const accuracyRatio = matchAttempts > 0 ? Math.min(1, nextMatched.length / (matchAttempts + 1)) : 1;
          const points = Math.round(20 + accuracyRatio * 15);
          const nextScore = matchingScore + points;
          setMatchingScore(nextScore);
          setMatchCoachMsg(
            isZh
              ? wordObj
                ? `配对成功！${wordObj.chinese}（${wordObj.pinyin}）· ${wordObj.english}！`
                : '配对成功！'
              : wordObj
              ? `Matched ${wordObj.english} (${wordObj.phonicsParts.join('-')}) · ${wordObj.chinese}!`
              : 'Matched!'
          );
          onHighScore('matching', selectedTier, nextScore);
          onAwardStars(2, isZh ? 'chinese' : 'english');
          onWordMastered(firstCard.wordId);
        }, 420);
      } else {
        const nextMisses = consecutiveMisses + 1;
        setConsecutiveMisses(nextMisses);
        setMatchCoachMsg(
          isZh
            ? nextMisses >= 3
              ? '放慢速度哦，先记住每张图和汉字的位置再翻下一张！'
              : `不太一样哦，记住“${firstCard?.label}”和“${secondCard?.label}”在哪里！`
            : nextMisses >= 3
            ? 'Slow down and look at each picture & word carefully before flipping the next card!'
            : `Not a match — remember where "${firstCard?.label}" and "${secondCard?.label}" are!`
        );
        setTimeout(() => {
          setFlippedKeys([]);
          setMatchingLocked(false);
        }, 950);
      }
    }
  };

  const placePuzzlePiece = (pieceId: string, pieceText: string, targetIndex: number) => {
    const expectedParts = getPuzzleExpectedParts(currentWord);
    if (puzzleSlots[targetIndex] !== null) return;
    if (expectedParts[targetIndex] !== pieceText) {
      speakText(
        isZh ? `再试试看把 ${pieceText} 放到别的位置` : `Try another spot for ${pieceText}`,
        isZh ? 'zh-CN' : 'en-US',
        { rate: 0.9 }
      );
      return;
    }
    playPopSound();
    const nextSlots = [...puzzleSlots];
    nextSlots[targetIndex] = pieceText;
    setPuzzleSlots(nextSlots);
    setPuzzlePool((prev) => prev.filter((p) => p.id !== pieceId));

    if (nextSlots.every((s) => s !== null)) {
      playSuccessChime();
      setPuzzleComplete(true);
      const nextScore = puzzleScore + 30;
      setPuzzleScore(nextScore);
      onHighScore('puzzle', selectedTier, nextScore);
      onAwardStars(
        3,
        currentWord.category === 'number' ? 'numbers' : isZh ? 'chinese' : currentWord.category
      );
      onUnlockBadge('badge-phonics-pro');
      speakText(
        isZh ? `太棒了！${currentWord.chinese}！` : `Awesome! ${currentWord.english.toLowerCase()}!`,
        isZh ? 'zh-CN' : 'en-US'
      );
    }
  };

  const leaderboardEntries = useMemo(() => {
    const family = allChildren.map((c) => ({
      id: c.id,
      name: c.name,
      ageLabel: isZh ? `${c.age} 岁` : `Age ${c.age}`,
      stars: c.stats.stars,
      avatar: c.avatar,
    }));
    const peers = FRIENDLY_CLASSMATES.map((p) => ({
      id: p.id,
      name: p.name,
      ageLabel: isZh ? p.ageLabel.replace('Age ', '') + ' 岁' : p.ageLabel,
      stars: p.stars,
      avatar: {
        character: p.character,
        backdropColor: p.color,
        shirtColor: '#6D8B74',
        accessory: 'none' as const,
      },
    }));
    return [...family, ...peers].sort((a, b) => b.stars - a.stars);
  }, [allChildren, isZh]);

  const accuracyPct = matchAttempts > 0 ? Math.min(100, Math.round((matchedIds.length / matchAttempts) * 100)) : 100;
  const allPairsFound = matchedIds.length === matchingWords.length && matchingWords.length > 0;

  return (
    <section className="space-y-6">
      {/* Age Tier, Language Switcher & Mode Toolbar */}
      <div className="bg-white border border-[#E8DFD1] rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[#7A6D61] font-medium">
              {isZh
                ? `${tierInfo.nameZh} · ${tierInfo.agesLabelZh} · ${tierInfo.descriptionZh}`
                : `${tierInfo.name} Level · ${tierInfo.agesLabel} · ${tierInfo.description}`}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 mt-2 bg-[#F7F1E5] p-1 rounded-xl w-fit">
              {AGE_TIERS.map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => {
                    setSelectedTier(tier.id);
                    setMatchingStyle(tier.id === '1-2' ? 'guided' : 'memory');
                    setSelectedWordId(null);
                    setWordBatchSeed((s) => s + 1);
                    resetMatchingRound();
                  }}
                  className={`px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedTier === tier.id
                      ? 'bg-white text-[#2B241D] shadow-sm'
                      : 'text-[#6E6155] hover:text-[#2B241D]'
                  }`}
                >
                  {isZh ? `${tier.nameZh} (${tier.agesLabelZh})` : `${tier.name} (${tier.agesLabel})`}
                </button>
              ))}
            </div>
          </div>

          {/* Game Language Switcher: English / 中文版 */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-medium text-[#7A6D61] inline-flex items-center gap-1">
              <Languages className="w-3.5 h-3.5 text-[#3D7A5A]" />
              {isZh ? '游戏语言' : 'Game Language'}
            </span>
            <div className="flex items-center gap-1 bg-[#F7F1E5] p-1 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  onChangeGameLang('en');
                  resetMatchingRound();
                }}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  gameLang === 'en'
                    ? 'bg-white text-[#2B241D] shadow-sm'
                    : 'text-[#6E6155] hover:text-[#2B241D]'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeGameLang('zh');
                  resetMatchingRound();
                }}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  gameLang === 'zh'
                    ? 'bg-[#E07A5F] text-white shadow-sm'
                    : 'text-[#6E6155] hover:text-[#2B241D]'
                }`}
              >
                中文版
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-[#F7F1E5] p-1 rounded-xl w-fit">
          {(
            [
              { id: 'canvas', label: isZh ? '2D 识字画布' : '2D Word Canvas' },
              {
                id: 'writing',
                label: isZh
                  ? selectedTier === '1-2'
                    ? '涂鸦画画'
                    : selectedTier === '3-4'
                    ? '田字格描红'
                    : '中文写字工坊'
                  : selectedTier === '1-2'
                  ? 'Scribble & Draw'
                  : selectedTier === '3-4'
                  ? 'Trace ABC & 123'
                  : 'Write Words',
              },
              { id: 'math', label: isZh ? '趣味数学' : 'Math Play' },
              { id: 'matching', label: isZh ? '翻牌配对' : 'Matching Cards' },
              {
                id: 'puzzle',
                label: isZh
                  ? selectedTier === '1-2'
                    ? '形状配对'
                    : '汉字拼音拼图'
                  : selectedTier === '1-2'
                  ? 'Shape Sorter'
                  : 'Letter Puzzle',
              },
              { id: 'rewards', label: isZh ? '徽章与星星榜' : 'Badges & Leaderboard' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setGameMode(tab.id)}
              className={`px-3.5 py-1.5 min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                gameMode === tab.id
                  ? 'bg-[#3D7A5A] text-white'
                  : 'text-[#6E6155] hover:text-[#2B241D]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Category, Themed Filters, Daily Rotation, Surprise Me & Mom's Custom Cards */}
      {(gameMode === 'canvas' || (gameMode === 'puzzle' && selectedTier !== '1-2')) && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5 bg-[#F7F1E5] p-1 rounded-xl">
              {(
                isZh
                  ? ([
                      { id: 'all', label: '全部主题' },
                      { id: 'chinese', label: '汉字识字' },
                      { id: 'english', label: '日常双语词' },
                      { id: 'number', label: '123 数字' },
                    ] as const)
                  : ([
                      { id: 'all', label: 'All Topics' },
                      { id: 'english', label: 'English Phonics' },
                      { id: 'chinese', label: '中文 Chinese' },
                      { id: 'number', label: '123 Numbers' },
                    ] as const)
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategoryFilter(cat.id);
                    setSelectedWordId(null);
                    setWordBatchSeed((s) => s + 1);
                  }}
                  className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    categoryFilter === cat.id
                      ? 'bg-white text-[#2B241D] shadow-sm'
                      : 'text-[#6E6155] hover:text-[#2B241D]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {filteredWords.length > WORDS_PER_PLAY && (
                <button
                  type="button"
                  onClick={() => {
                    playPopSound();
                    setSelectedWordId(null);
                    setWordBatchSeed((s) => s + 1);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg border border-[#D4E6DA] bg-[#F4FAF6] text-xs font-semibold text-[#2B5B41] hover:bg-[#E7F4EC] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#3D7A5A]" />
                  {isZh ? '换一批 10 个词' : 'New 10 Words'}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  if (displayedWords.length === 0) return;
                  const pool =
                    displayedWords.length > 1
                      ? displayedWords.filter((w) => w.id !== currentWord.id)
                      : displayedWords;
                  const picked = pool[Math.floor(Math.random() * pool.length)];
                  if (picked) {
                    playPopSound();
                    setSelectedWordId(picked.id);
                    speakText(
                      isZh ? picked.chinese : picked.english.toLowerCase(),
                      isZh ? 'zh-CN' : 'en-US'
                    );
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg border border-[#E5D9C5] bg-white text-xs font-semibold text-[#2B241D] hover:bg-[#F7F1E5] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5 text-[#E07A5F]" />
                {isZh ? '随机抽词' : 'Surprise Me'}
              </button>

              <button
                type="button"
                onClick={() => setShowAddWordModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg bg-[#E07A5F] hover:bg-[#C9654B] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {isZh ? '添加词语' : 'Add Word'}
              </button>

              <button
                type="button"
                onClick={() =>
                  isZh
                    ? speakTeacher(
                        `${currentWord.chinese}！我们一起来说，${currentWord.chinese}！你真棒！`,
                        'zh-CN'
                      )
                    : speakTeacher(
                        `${currentWord.english.toLowerCase()}! Can you say ${currentWord.english.toLowerCase()}? Say it with me! ${currentWord.english.toLowerCase()}! Great job!`,
                        'en-US'
                      )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg border border-[#E5D9C5] bg-white text-xs font-medium text-[#2B241D] hover:bg-[#F7F1E5] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Volume2 className="w-4 h-4 text-[#3D7A5A]" />
                {isZh ? '语音导读' : 'Voice Guide'}
              </button>
            </div>
          </div>

          {/* Themed Packs Filter Bar */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-[#7A6D61] mr-1">
              {isZh ? '主题词包：' : 'Themes:'}
            </span>
            <button
              type="button"
              onClick={() => {
                setThemeFilter('all');
                setSelectedWordId(null);
                setWordBatchSeed((s) => s + 1);
              }}
              className={`px-3 py-1 min-h-[32px] rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                themeFilter === 'all'
                  ? 'bg-[#2B241D] text-white border-[#2B241D]'
                  : 'bg-white text-[#5C5045] border-[#E8DFD1] hover:bg-[#F7F1E5]'
              }`}
            >
              {isZh ? '全部' : 'All'}
            </button>
            {WORD_THEMES.map((th) => (
              <button
                key={th.id}
                type="button"
                onClick={() => {
                  setThemeFilter(th.id);
                  setSelectedWordId(null);
                  setWordBatchSeed((s) => s + 1);
                }}
                className={`px-3 py-1 min-h-[32px] rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  themeFilter === th.id
                    ? 'bg-[#3D7A5A] text-white border-[#3D7A5A]'
                    : 'bg-white text-[#5C5045] border-[#E8DFD1] hover:bg-[#F7F1E5]'
                }`}
              >
                {isZh ? th.labelZh : th.label}
              </button>
            ))}
          </div>

          {displayedWords.length === 0 ? (
            <div className="bg-white border border-[#E8DFD1] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#6E6155]">
                {themeFilter === 'mom'
                  ? isZh
                    ? '妈妈还没有添加这个年龄段的自制卡，点“添加词语”创建第一张吧！'
                    : 'No custom Mom Cards in this age tier yet — tap “Add Word” to create one!'
                  : isZh
                  ? '当前筛选条件下没有词语，点击重置查看全部词语。'
                  : 'No words match this filter combination.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('all');
                  setThemeFilter('all');
                  setSelectedWordId(null);
                  setWordBatchSeed((s) => s + 1);
                }}
                className="px-3 py-1.5 rounded-lg border border-[#DDD1BE] bg-[#FDF9F0] text-xs font-semibold text-[#2B241D] cursor-pointer"
              >
                {isZh ? '显示全部' : 'Show All'}
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredWords.length > WORDS_PER_PLAY && (
                <p className="text-xs text-[#7A6D61]">
                  {isZh
                    ? `本次练习展示 ${displayedWords.length} 个词语（词库共 ${filteredWords.length} 个 · 点“换一批 10 个词”随时刷新）`
                    : `Showing ${displayedWords.length} words this play · ${filteredWords.length} in pack (tap “New 10 Words” to churn a fresh set)`}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {displayedWords.map((w) => {
                  const isSelected = w.id === currentWord.id;
                  const isMastered = activeChild.stats.wordsMastered.includes(w.id);
                  const isDailyPick = w.id === dailyWordId;
                  return (
                    <div key={w.id} className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedWordId(w.id);
                          speakText(
                            isZh ? w.chinese : w.english.toLowerCase(),
                            isZh ? 'zh-CN' : 'en-US'
                          );
                        }}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[42px] rounded-xl border text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isSelected
                          ? 'bg-[#2B241D] text-white border-[#2B241D]'
                          : 'bg-white text-[#2B241D] border-[#E8DFD1] hover:bg-[#F7F1E5]'
                      }`}
                    >
                      <span>{w.emoji}</span>
                      {isZh ? (
                        <>
                          <span>{w.chinese}</span>
                          <span className="opacity-75">· {w.english}</span>
                        </>
                      ) : (
                        <>
                          <span>{w.english}</span>
                          <span className="opacity-75">· {w.chinese}</span>
                        </>
                      )}
                      {isDailyPick && (
                        <span
                          title={isZh ? '今日推荐生词' : 'Today’s Fresh Pick'}
                          className="text-[10px] font-semibold opacity-80"
                        >
                          · {isZh ? '今日' : 'Today'}
                        </span>
                      )}
                      {isMastered && <Check className="w-3.5 h-3.5 text-[#4ADE80]" />}
                    </button>
                    {w.isCustom && (
                      <button
                        type="button"
                        onClick={() =>
                          setCustomWords((prev) => prev.filter((item) => item.id !== w.id))
                        }
                        aria-label={`Delete custom word ${w.english}`}
                        className="p-2 rounded-lg text-[#7A6D61] hover:text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mode 1: Responsive 2D Canvas + Voice Practice */}
      {gameMode === 'canvas' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8">
            <WordCanvasGame
              word={currentWord}
              ageTier={selectedTier}
              lang={gameLang}
              highScore={activeChild.stats.highScores.canvasTap[selectedTier] || 0}
              wordProgress={{
                current: currentWordIndex + 1,
                total: displayedWords.length,
              }}
              onNextWord={handleNextWord}
              onScoreEarned={(pts, total) => {
                onAwardStars(
                  1,
                  currentWord.category === 'number' ? 'numbers' : isZh ? 'chinese' : currentWord.category
                );
                onHighScore('canvasTap', selectedTier, total);
                if (pts >= 20) onUnlockBadge('badge-first-word');
              }}
              onWordMastered={(id) => {
                onWordMastered(id);
                onUnlockBadge('badge-first-word');
              }}
            />
          </div>
          <div className="lg:col-span-4 space-y-4">
            <VoicePracticePanel
              childId={activeChild.id}
              word={currentWord}
              lang={gameLang}
              onVoiceSuccess={(pts) => {
                onAwardStars(2, 'voice');
                onHighScore('voice', selectedTier, (activeChild.stats.highScores.voice[selectedTier] || 0) + pts);
                onUnlockBadge('badge-voice-star');
              }}
            />

            <div className="bg-white border border-[#E8DFD1] rounded-2xl p-4 sm:p-5">
              <p className="text-xs font-medium text-[#7A6D61]">
                {isZh ? '双语识字卡' : 'Bilingual Word Card'}
              </p>
              <div className="mt-2 flex items-center justify-between">
                {isZh ? (
                  <>
                    <div>
                      <p className="text-2xl font-bold text-[#E07A5F]">{currentWord.chinese}</p>
                      <p className="text-sm text-[#3D7A5A] font-medium">拼音：{currentWord.pinyin}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xl font-bold text-[#2B241D]">{currentWord.english}</p>
                      <p className="text-xs text-[#6E6155]">{currentWord.phonicsParts.join(' - ')}</p>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <p className="text-2xl font-bold text-[#2B241D]">{currentWord.english}</p>
                      <p className="text-sm text-[#3D7A5A] font-medium">
                        Phonics: {currentWord.phonicsParts.join(' - ')}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-bold text-[#E07A5F]">{currentWord.chinese}</p>
                      <p className="text-xs text-[#6E6155]">{currentWord.pinyin}</p>
                    </div>
                  </>
                )}
              </div>
              <p className="text-xs text-[#6E6155] mt-3 pt-3 border-t border-[#F0E7D8]">
                {isZh ? currentWord.promptEn : currentWord.promptZh}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Mode 1B: Age-Tiered Drawing, Tracing & Word Writing */}
      {gameMode === 'writing' && (
        <WritingPracticeGame
          childId={activeChild.id}
          childName={activeChild.name}
          childAge={activeChild.age}
          ageTier={selectedTier}
          lang={gameLang}
          highScore={activeChild.stats.highScores.writing?.[selectedTier] || 0}
          onScoreEarned={(_pts, total) => {
            onAwardStars(2, 'writing');
            onHighScore('writing', selectedTier, total);
          }}
          onUnlockBadge={onUnlockBadge}
          onSavedToPortfolio={() => onAwardStars(1, 'writing')}
        />
      )}

      {/* Mode 2: Age-Appropriate Interactive 2D Canvas Math */}
      {gameMode === 'math' && (
        <MathCanvasGame
          ageTier={selectedTier}
          lang={gameLang}
          highScore={activeChild.stats.highScores.math?.[selectedTier] || 0}
          onScoreEarned={(_pts, total) => {
            onAwardStars(2, 'math');
            onHighScore('math', selectedTier, total);
          }}
          onUnlockMathBadge={() => onUnlockBadge('badge-math-whiz')}
        />
      )}

      {/* Mode 3: Mindful Matching Cards (Guided & Memory Modes) */}
      {gameMode === 'matching' && (
        <div className="bg-white border border-[#E8DFD1] rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-[#2B241D]">
                {isZh
                  ? `趣味汉字配对（${tierInfo.nameZh}）`
                  : `Mindful Word Matching (${tierInfo.name})`}
              </h3>
              <p className="text-xs text-[#6E6155]">
                {isZh
                  ? matchingStyle === 'guided'
                    ? '先听一听目标中文词，再分别点出它的图画和汉字卡片！'
                    : '每次翻两张卡片，仔细听发音，记住每张图片和汉字的位置。'
                  : matchingStyle === 'guided'
                  ? 'Listen to the target word, then tap both its picture and English phonics card!'
                  : 'Flip two cards per turn, listen carefully, and remember where each word lives.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1 bg-[#F7F1E5] p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setMatchingStyle('guided');
                    resetMatchingRound();
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    matchingStyle === 'guided' ? 'bg-white text-[#2B241D] shadow-sm' : 'text-[#6E6155]'
                  }`}
                >
                  {isZh ? '引导找一找' : 'Guided Find'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMatchingStyle('memory');
                    resetMatchingRound();
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    matchingStyle === 'memory' ? 'bg-white text-[#2B241D] shadow-sm' : 'text-[#6E6155]'
                  }`}
                >
                  {isZh ? '翻牌记忆' : 'Memory Flip'}
                </button>
              </div>

              <div className="text-xs sm:text-sm tabular-nums text-[#5C5045]">
                {isZh ? '得分' : 'Score'}{' '}
                <strong className="font-mono text-[#2B241D]">{matchingScore}</strong> ·{' '}
                {isZh ? '准确率' : 'Accuracy'}{' '}
                <strong className="font-mono text-[#3D7A5A]">{accuracyPct}%</strong>
              </div>

              <button
                type="button"
                onClick={resetMatchingRound}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg border border-[#DDD1BE] text-xs font-medium text-[#5C5045] hover:bg-[#F7F1E5] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {isZh ? '重新洗牌' : 'Shuffle New Round'}
              </button>
            </div>
          </div>

          {/* Guided Target Prompt Banner */}
          {matchingStyle === 'guided' && guidedTargetWord && (
            <div className="bg-[#FDF9F0] border border-[#E8DFD1] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="text-3xl">{guidedTargetWord.emoji}</span>
                <div>
                  <p className="text-xs text-[#7A6D61] font-medium">
                    {isZh ? '请找出这一对配对卡片：' : 'Find this matching pair:'}
                  </p>
                  <p className="text-base font-bold text-[#2B241D]">
                    {isZh ? (
                      <>
                        {guidedTargetWord.chinese}（{guidedTargetWord.pinyin}） ·{' '}
                        <span className="text-[#3D7A5A]">{guidedTargetWord.english}</span>
                      </>
                    ) : (
                      <>
                        {guidedTargetWord.english} ({guidedTargetWord.phonicsParts.join('-')}) ·{' '}
                        <span className="text-[#3D7A5A]">{guidedTargetWord.chinese}</span>
                      </>
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  speakText(
                    isZh ? `请找出${guidedTargetWord.chinese}` : `Find ${guidedTargetWord.english}`,
                    isZh ? 'zh-CN' : 'en-US'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#3D7A5A] text-white text-xs font-semibold cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                {isZh ? '听目标词' : 'Hear Target'}
              </button>
            </div>
          )}

          {matchCoachMsg && (
            <p
              className={`text-xs font-medium px-3.5 py-2 rounded-xl border ${
                consecutiveMisses >= 2
                  ? 'bg-[#FFF4E5] border-[#F2D18A] text-[#9A3412]'
                  : 'bg-[#F4FAF6] border-[#D4E9DB] text-[#2B5B41]'
              }`}
            >
              {matchCoachMsg}
            </p>
          )}

          <div
            className={`grid gap-3 ${
              selectedTier === '1-2'
                ? 'grid-cols-2 sm:grid-cols-3'
                : selectedTier === '3-4'
                ? 'grid-cols-2 sm:grid-cols-4'
                : 'grid-cols-3 sm:grid-cols-4'
            }`}
          >
            {matchingDeck.map((card) => {
              const isMatched = matchedIds.includes(card.wordId);
              const isSelected = flippedKeys.includes(card.key);
              const showFace = matchingStyle === 'guided' || isSelected || isMatched;
              return (
                <button
                  key={card.key}
                  type="button"
                  disabled={matchingLocked && !isSelected && !isMatched}
                  onClick={() => handleMatchCardClick(card)}
                  className={`min-h-[110px] sm:min-h-[124px] rounded-2xl border p-3 flex flex-col items-center justify-center text-center transition-all cursor-pointer ${
                    isMatched
                      ? 'bg-[#EAF4EE] border-[#3D7A5A] text-[#2B241D]'
                      : isSelected
                      ? 'bg-[#FFF8F2] border-[#E07A5F] ring-2 ring-[#E07A5F]/30 text-[#2B241D]'
                      : showFace
                      ? 'bg-white border-[#E5D9C5] text-[#2B241D] hover:border-[#3D7A5A]'
                      : 'bg-[#F7F1E5] border-[#E5D9C5] text-[#6E6155] hover:bg-[#EFE4D1]'
                  }`}
                >
                  {showFace ? (
                    <>
                      <span className={card.kind === 'visual' ? 'text-4xl mb-1' : 'text-xl font-bold'}>
                        {card.label}
                      </span>
                      <span className="text-xs font-medium text-[#5C5045]">{card.sub}</span>
                    </>
                  ) : (
                    <span className="text-2xl">🌱</span>
                  )}
                </button>
              );
            })}
          </div>

          {allPairsFound && (
            <div className="bg-[#EAF4EE] border border-[#B7DBC5] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-[#2B5B41]">
                  {isZh
                    ? `本轮完成！准确率 ${accuracyPct}% · 得分 ${matchingScore}`
                    : `Round Complete! ${accuracyPct}% Accuracy · Score ${matchingScore}`}
                </p>
                <p className="text-xs text-[#2B5B41]">
                  {isZh
                    ? `配对成功的词语已加入 ${activeChild.name} 的已掌握词汇表。`
                    : `Every matched word has been added to ${activeChild.name}’s mastered list.`}
                </p>
              </div>
              <button
                type="button"
                onClick={resetMatchingRound}
                className="px-4 py-2 rounded-xl bg-[#3D7A5A] text-white text-xs font-semibold cursor-pointer"
              >
                {isZh ? '再玩一轮' : 'Play Another Round'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Mode 4: Shape Sorter for Ages 1-2 OR Drag-and-Drop Puzzle for Ages 3-6 */}
      {gameMode === 'puzzle' && selectedTier === '1-2' && (
        <ShapeSorterGame
          lang={gameLang}
          highScore={activeChild.stats.highScores.puzzle['1-2'] || 0}
          onScoreEarned={(_pts, total) => {
            onAwardStars(2, isZh ? 'chinese' : 'english');
            onHighScore('puzzle', '1-2', total);
          }}
          onCompleteBadge={() => onUnlockBadge('badge-first-word')}
        />
      )}

      {gameMode === 'puzzle' && selectedTier !== '1-2' && (
        <div className="bg-white border border-[#E8DFD1] rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-lg font-semibold text-[#2B241D] flex items-center gap-2">
                <Puzzle className="w-5 h-5 text-[#3D7A5A]" />
                {isZh
                  ? selectedTier === '5-6'
                    ? '汉字组词拼图'
                    : '拼音与汉字拼图'
                  : selectedTier === '5-6'
                  ? 'Letter Builder Puzzle'
                  : 'Phonics Chunk Puzzle'}
              </h3>
              <p className="text-xs text-[#6E6155]">
                {isZh
                  ? '把下面的字块拖到虚线框里（或者直接点击字块，自动放入下一个空位）。'
                  : 'Drag a tile into the matching slot (or tap a tile to place it into the next open slot).'}
              </p>
            </div>
            <div className="flex items-center gap-3 text-sm tabular-nums">
              <span>
                {isZh ? '最高分' : 'Best'}{' '}
                <strong className="font-mono text-[#3D7A5A]">
                  {Math.max(puzzleScore, activeChild.stats.highScores.puzzle[selectedTier] || 0)}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => initPuzzleForWord(currentWord)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg border border-[#DDD1BE] text-xs font-medium text-[#5C5045] hover:bg-[#F7F1E5] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {isZh ? '重置' : 'Reset'}
              </button>
            </div>
          </div>

          <div className="flex flex-col items-center py-4 bg-[#FDF9F0] rounded-2xl border border-[#EFE6D7]">
            <div className="text-5xl mb-2">{currentWord.emoji}</div>
            <p className="text-base font-semibold text-[#3D7A5A] mb-5">
              {isZh
                ? `${currentWord.pinyin} · ${currentWord.english}`
                : `${currentWord.chinese} · ${currentWord.pinyin}`}
            </p>

            <div className="flex flex-wrap justify-center gap-2.5 mb-6 px-3">
              {puzzleSlots.map((filled, idx) => (
                <div
                  key={idx}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const id = e.dataTransfer.getData('text/piece-id');
                    const text = e.dataTransfer.getData('text/piece-text');
                    if (id && text) placePuzzlePiece(id, text, idx);
                  }}
                  className={`min-w-[64px] px-4 h-16 rounded-xl border-2 border-dashed flex items-center justify-center text-xl font-bold transition-colors ${
                    filled
                      ? 'bg-[#EAF4EE] border-[#3D7A5A] text-[#2B241D] border-solid'
                      : 'bg-white border-[#CBBBA3] text-[#A89884]'
                  }`}
                >
                  {filled || '?'}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap justify-center gap-2.5 px-3">
              {puzzlePool.map((piece) => (
                <button
                  key={piece.id}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/piece-id', piece.id);
                    e.dataTransfer.setData('text/piece-text', piece.text);
                  }}
                  onClick={() => {
                    const nextEmpty = puzzleSlots.findIndex((s) => s === null);
                    if (nextEmpty !== -1) {
                      placePuzzlePiece(piece.id, piece.text, nextEmpty);
                    }
                  }}
                  className="min-w-[60px] px-4 h-14 rounded-xl bg-white border border-[#D8CBB8] shadow-sm hover:border-[#E07A5F] text-lg font-bold text-[#2B241D] cursor-grab active:cursor-grabbing"
                >
                  {piece.text}
                </button>
              ))}
            </div>

            {puzzleComplete && (
              <div className="mt-5 flex items-center gap-2 text-sm font-semibold text-[#3D7A5A]">
                <Sparkles className="w-4 h-4" />
                <span>
                  {isZh
                    ? `太棒啦！你拼出了“${currentWord.chinese}”（${currentWord.pinyin}）！`
                    : `You built ${currentWord.english} (${currentWord.phonicsParts.join('-')})!`}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mode 5: Animated Reward Badges & Friendly Leaderboard */}
      {gameMode === 'rewards' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 bg-white border border-[#E8DFD1] rounded-2xl p-5">
            <h3 className="text-lg font-semibold text-[#2B241D] flex items-center gap-2 mb-4">
              <Award className="w-5 h-5 text-[#D97706]" />
              {isZh ? '动态奖励徽章' : 'Animated Reward Badges'}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {REWARD_BADGES.map((badge) => {
                const unlocked = activeChild.stats.unlockedBadges.includes(badge.id);
                return (
                  <div
                    key={badge.id}
                    className={`rounded-xl border p-3.5 text-center transition-transform ${
                      unlocked
                        ? 'bg-[#FFFBF2] border-[#F2D18A] hover:-translate-y-0.5'
                        : 'bg-[#F8F4EC] border-[#EAE1D2] opacity-60'
                    }`}
                  >
                    <div className={`text-3xl mb-1.5 ${unlocked ? 'animate-bounce' : ''}`}>
                      {badge.icon}
                    </div>
                    <p className="text-sm font-semibold text-[#2B241D]">
                      {isZh ? badge.titleZh : badge.title}
                    </p>
                    <p className="text-xs text-[#6E6155] mt-0.5">
                      {isZh ? badge.subtitleZh : badge.subtitle}
                    </p>
                    <p className="text-[11px] font-medium mt-2 text-[#3D7A5A]">
                      {unlocked ? (isZh ? '已获得' : 'Earned') : isZh ? '继续加油' : 'Keep playing'}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-[#E8DFD1] rounded-2xl p-5">
            <h3 className="text-lg font-semibold text-[#2B241D] flex items-center gap-2 mb-4">
              <Trophy className="w-5 h-5 text-[#E07A5F]" />
              {isZh ? '小伙伴星星榜' : 'Friendly Star Board'}
            </h3>
            <div className="divide-y divide-[#F0E7D8]">
              {leaderboardEntries.map((entry, idx) => {
                const isMe = entry.id === activeChild.id;
                return (
                  <div key={entry.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 text-sm font-mono font-semibold text-[#7A6D61] tabular-nums">
                        #{idx + 1}
                      </span>
                      <AvatarSvg avatar={entry.avatar} size={40} />
                      <div className="min-w-0">
                        {isMe && editingBoardName && onRenameChild ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const trimmed = boardNameDraft.trim();
                              if (trimmed) onRenameChild(trimmed);
                              setEditingBoardName(false);
                            }}
                            className="flex items-center gap-1.5"
                          >
                            <input
                              type="text"
                              value={boardNameDraft}
                              onChange={(e) => setBoardNameDraft(e.target.value)}
                              maxLength={24}
                              autoFocus
                              className="w-28 px-2 py-1 rounded-lg border border-[#3D7A5A] bg-[#FDF9F0] text-xs font-semibold text-[#2B241D]"
                            />
                            <button
                              type="submit"
                              aria-label="Save name"
                              className="p-1 rounded-lg bg-[#3D7A5A] text-white cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingBoardName(false);
                                setBoardNameDraft(activeChild.name);
                              }}
                              aria-label="Cancel edit"
                              className="p-1 rounded-lg border border-[#DDD1BE] text-[#6E6155] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </form>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <p className="text-sm font-semibold text-[#2B241D] truncate">
                              {entry.name} {isMe ? (isZh ? '(你)' : '(You)') : ''}
                            </p>
                            {isMe && onRenameChild && (
                              <button
                                type="button"
                                onClick={() => {
                                  setBoardNameDraft(activeChild.name);
                                  setEditingBoardName(true);
                                }}
                                aria-label="Edit child name"
                                className="p-1 rounded-md text-[#7A6D61] hover:text-[#2B241D] hover:bg-[#F7F1E5] cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                        <p className="text-xs text-[#7A6D61]">{entry.ageLabel}</p>
                      </div>
                    </div>
                    <div className="text-right tabular-nums shrink-0">
                      <span className="font-mono font-bold text-sm text-[#D97706]">{entry.stars}</span>
                      <span className="text-xs text-[#7A6D61] ml-1">{isZh ? '颗星' : 'stars'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {showAddWordModal && (
        <AddCustomWordModal
          defaultTier={selectedTier}
          lang={gameLang}
          onClose={() => setShowAddWordModal(false)}
          onAdd={(newWord) => {
            setCustomWords((prev) => [newWord, ...prev]);
            setSelectedTier(newWord.ageTier);
            setCategoryFilter('all');
            if (newWord.theme) setThemeFilter(newWord.theme);
            setSelectedWordId(newWord.id);
            playSuccessChime();
            speakText(isZh ? newWord.chinese : newWord.english, isZh ? 'zh-CN' : 'en-US');
          }}
        />
      )}
    </section>
  );
};
