export type AgeTierId = '1-2' | '3-4' | '5-6';

export type GameLanguage = 'en' | 'zh';

export type MainSection =
  | 'learn'
  | 'songs'
  | 'stretch'
  | 'explore'
  | 'pets'
  | 'studio'
  | 'parent';

export interface AvatarConfig {
  character: 'bunny' | 'bear' | 'fox' | 'panda' | 'duck';
  backdropColor: string;
  shirtColor: string;
  accessory: 'none' | 'glasses' | 'crown' | 'flower' | 'scarf';
}

export type WordThemeId = 'sg' | 'animals' | 'food' | 'weather' | 'values' | 'mom';

export interface WordEntry {
  id: string;
  ageTier: AgeTierId;
  category: 'english' | 'chinese' | 'number';
  theme?: WordThemeId;
  isCustom?: boolean;
  english: string;
  phonicsParts: string[];
  phonicsSounds: string[];
  chinese: string;
  pinyin: string;
  chineseParts?: string[];
  pinyinParts?: string[];
  numberValue?: number;
  emoji: string;
  sceneTheme: 'meadow' | 'sky' | 'kitchen' | 'forest' | 'ocean';
  color: string;
  promptEn: string;
  promptZh: string;
}

export interface MathChallenge {
  id: string;
  ageTier: AgeTierId;
  kind: 'count' | 'add' | 'subtract' | 'bond' | 'skip';
  title: string;
  titleZh?: string;
  questionEn: string;
  questionZh: string;
  leftCount: number;
  rightCount: number;
  sequence?: number[];
  answer: number;
  choices: number[];
  emoji: string;
}

export interface WritingPrompt {
  id: string;
  ageTier: AgeTierId;
  kind: 'scribble' | 'prewrite' | 'alphabet' | 'number' | 'chinese' | 'word';
  glyph: string;
  label: string;
  labelZh?: string;
  spokenEn: string;
  spokenZh: string;
  phonicsHint?: string;
  phonicsHintZh?: string;
  pinyin?: string;
  emoji: string;
}

export interface MelodyNote {
  freq: number; // 0 for rest
  beats: number;
}

export interface PhonicsSong {
  id: string;
  ageTier: AgeTierId;
  title: string;
  chineseTitle: string;
  focusWords: string[];
  bpm: number;
  melody: MelodyNote[];
  lyrics: {
    en: string;
    zh: string;
    pinyin?: string;
    beats: number;
  }[];
}

export interface StoryFable {
  id: string;
  ageTier: AgeTierId;
  kind: 'rhyme' | 'fable';
  title: string;
  chineseTitle: string;
  moral: string;
  imagePath?: string;
  bpm?: number;
  melody?: MelodyNote[];
  lines: {
    en: string;
    zh: string;
    pinyin: string;
    beats?: number;
  }[];
}

export interface StretchRoutine {
  id: string;
  ageTier: AgeTierId;
  title: string;
  chineseTitle: string;
  rhymeCue: string;
  durationSec: number;
  pose: 'reach' | 'bunny' | 'tree' | 'butterfly' | 'star';
  instructions: string;
}

export type PetOutfit = 'none' | 'sweater' | 'raincoat' | 'sailor';
export type PetHat = 'none' | 'crown' | 'bow' | 'sunglasses';
export type PetEnvironment = 'meadow' | 'bedroom' | 'garden' | 'beach';

export interface PetDecorationItem {
  id: string;
  emoji: string;
  label: string;
  xRatio: number; // 0.08..0.92 across canvas
  yRatio: number; // 0.12..0.90 across canvas
}

export interface PetState {
  petId: 'mochi' | 'pudding' | 'biscuit';
  name: string;
  species: string;
  hunger: number;
  hydration: number;
  happiness: number;
  energy: number;
  cleanliness: number;
  lastFedMeal: string;
  scheduleCompleted: string[];
  outfit: PetOutfit;
  outfitColor: string;
  hat: PetHat;
  environment: PetEnvironment;
  decorations: PetDecorationItem[];
  nextMealDueAt: number;
  feedingIntervalMin: number;
}

export interface ChildStats {
  stars: number;
  wordsMastered: string[];
    highScores: {
      canvasTap: Record<AgeTierId, number>;
      matching: Record<AgeTierId, number>;
      puzzle: Record<AgeTierId, number>;
      voice: Record<AgeTierId, number>;
      math?: Record<AgeTierId, number>;
      writing?: Record<AgeTierId, number>;
    };
    unlockedBadges: string[];
    streakDays: number;
    screenSecondsToday: number;
    dailyLimitMinutes: number;
    activityCounts: {
      english: number;
      chinese: number;
      numbers: number;
      voice: number;
      exercise: number;
      art: number;
      explore: number;
      math?: number;
      writing?: number;
    };
  }

export interface ChildProfile {
  id: string;
  name: string;
  age: number;
  ageTier: AgeTierId;
  avatar: AvatarConfig;
  pet: PetState;
  stats: ChildStats;
}

export interface VoiceRecordingItem {
  id: string;
  childId: string;
  wordLabel: string;
  spokenTranscript: string;
  kind?: 'word' | 'singing' | 'story';
  createdAt: number;
  audioBlob: Blob;
}

export interface ExerciseRecordingItem {
  id: string;
  childId: string;
  routineTitle: string;
  durationSec: number;
  createdAt: number;
  videoBlob?: Blob;
  note: string;
}

export interface ArtworkItem {
  id: string;
  childId: string;
  title: string;
  childAge: number;
  createdAt: number;
  dataUrl: string;
  strokeCount: number;
}

export interface ImaginedStoryItem {
  id: string;
  childId: string;
  childIdea: string;
  title: string;
  chineseTitle: string;
  parentNote: string;
  createdAt: number;
  bilingualKeywords: {
    english: string;
    phonics: string;
    chinese: string;
    pinyin: string;
  }[];
  scenes: {
    caption: string;
    chineseCaption: string;
    palette: string;
    heroEmoji: string;
    propEmojis: string[];
    settingLabel: string;
  }[];
}

export interface PhotoDiscoveryItem {
  id: string;
  childId: string;
  imageDataUrl: string;
  englishWord: string;
  phonicsBreakdown: string;
  chineseWord: string;
  pinyin: string;
  kidExplanation: string;
  funFact: string;
  teachParentPrompt: string;
  category: string;
  createdAt: number;
}
