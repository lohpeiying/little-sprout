import React, { useState } from 'react';
import { AgeTierId, AvatarConfig, ChildProfile, GameLanguage, PetState } from '../types';
import { AGE_TIERS, PET_CATALOG } from '../data/curriculum';
import { AvatarSvg } from './AvatarSvg';
import { ProfileModalSavePayload } from './AvatarCustomizerModal';
import { ArrowLeft, ArrowRight, Check, Clock, Play, Sparkles, UserPlus } from 'lucide-react';

interface ProfileSetupPageProps {
  existingChildren: ChildProfile[];
  initialLang: GameLanguage;
  onBackToIntro: () => void;
  onCreateProfileAndStart: (payload: ProfileModalSavePayload, preferredLang: GameLanguage) => void;
  onSelectExistingChild: (childId: string, preferredLang: GameLanguage) => void;
}

const CHARACTERS: { id: AvatarConfig['character']; label: string }[] = [
  { id: 'bunny', label: 'Bunny' },
  { id: 'bear', label: 'Bear' },
  { id: 'fox', label: 'Fox' },
  { id: 'panda', label: 'Panda' },
  { id: 'duck', label: 'Duckling' },
];

const STARTER_ACCESSORIES: { id: AvatarConfig['accessory']; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'flower', label: 'Flower' },
  { id: 'glasses', label: 'Glasses' },
];

const STARTER_PETS: {
  id: PetState['petId'];
  name: string;
  species: string;
  imagePath: string;
  fallbackEmoji: string;
}[] = [
  {
    id: 'mochi',
    name: PET_CATALOG.mochi.name,
    species: PET_CATALOG.mochi.species,
    imagePath: '/src/assets/images/pet_bunny_mochi_1796442892835.jpg',
    fallbackEmoji: '🐰',
  },
  {
    id: 'pudding',
    name: PET_CATALOG.pudding.name,
    species: PET_CATALOG.pudding.species,
    imagePath: '/src/assets/images/pet_puppy_pudding_1796442893676.jpg',
    fallbackEmoji: '🐶',
  },
  {
    id: 'biscuit',
    name: PET_CATALOG.biscuit.name,
    species: PET_CATALOG.biscuit.species,
    imagePath: '/src/assets/images/pet_kitten_biscuit_1796442892955.jpg',
    fallbackEmoji: '🐱',
  },
];

const BACKDROPS = ['#FDE8D7', '#E1EFE6', '#E0F2FE', '#FEF3C7', '#FCE7F3'];
const SHIRTS = ['#E07A5F', '#3D7A5A', '#0284C7', '#D97706', '#7C3AED'];

export const ProfileSetupPage: React.FC<ProfileSetupPageProps> = ({
  existingChildren,
  initialLang,
  onBackToIntro,
  onCreateProfileAndStart,
  onSelectExistingChild,
}) => {
  const [name, setName] = useState('');
  const [age, setAge] = useState<number>(3);
  const [preferredLang, setPreferredLang] = useState<GameLanguage>(initialLang);
  const [avatar, setAvatar] = useState<AvatarConfig>({
    character: 'fox',
    backdropColor: '#E1EFE6',
    shirtColor: '#3D7A5A',
    accessory: 'none',
  });
  const [petId, setPetId] = useState<PetState['petId']>('mochi');
  const [nameError, setNameError] = useState('');
  const [brokenPetImgs, setBrokenPetImgs] = useState<Record<string, boolean>>({});

  const computeTier = (numAge: number): AgeTierId => {
    if (numAge <= 2) return '1-2';
    if (numAge <= 4) return '3-4';
    return '5-6';
  };

  const selectedTierId = computeTier(age);
  const selectedTierMeta = AGE_TIERS.find((t) => t.id === selectedTierId) || AGE_TIERS[1];
  const selectedPetMeta = STARTER_PETS.find((p) => p.id === petId) || STARTER_PETS[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError('Please enter your child’s name to create their profile.');
      return;
    }
    onCreateProfileAndStart(
      {
        name: trimmed,
        age,
        ageTier: selectedTierId,
        avatar,
        petId,
      },
      preferredLang
    );
  };

  return (
    <div className="min-h-screen bg-[#FDF9F0] text-[#2B241D] flex flex-col">
      {/* 3-Zone Top Bar */}
      <header className="border-b border-[#E8DFD1] bg-[#FDF9F0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={onBackToIntro}
            className="font-display text-lg font-bold tracking-tight text-[#2B241D] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Little Sprout Studio
          </button>

          <div className="hidden md:flex items-center gap-3 text-xs font-medium text-[#6E6155]">
            <button
              type="button"
              onClick={onBackToIntro}
              className="hover:text-[#2B241D] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
            >
              1. Introduction
            </button>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-[#2B241D] whitespace-nowrap shrink-0">
              2. Create Child Profile
            </span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap shrink-0">3. Start Games</span>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={onBackToIntro}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#DDD1BE] bg-white hover:bg-[#FAF4E8] text-xs font-semibold text-[#2B241D] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Introduction
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        <div className="mb-6">
          <p className="text-xs font-medium text-[#3D7A5A]">
            Step 2 of 2 · Personalize Before Playing
          </p>
          <h1 className="font-display text-2xl sm:text-4xl font-bold text-[#2B241D] mt-1 text-balance">
            Create a child profile to start games.
          </h1>
          <p className="text-sm text-[#5C5045] mt-1.5 max-w-2xl">
            Every profile saves its own age-matched phonics, Chinese words, math level, virtual pet,
            art portfolio, and daily healthy screen-time timer.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Form: Create New Profile */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 bg-white border border-[#E8DFD1] rounded-2xl p-5 sm:p-7 space-y-6"
          >
            <div className="flex items-center gap-2 border-b border-[#EFE6D7] pb-3">
              <UserPlus className="w-4 h-4 text-[#3D7A5A]" />
              <h2 className="text-base font-semibold text-[#2B241D]">New Child Profile</h2>
            </div>

            {/* Child Name */}
            <div>
              <label htmlFor="child-profile-name" className="block text-xs font-semibold text-[#5C5045] mb-1.5">
                Child’s Name
              </label>
              <input
                id="child-profile-name"
                type="text"
                value={name}
                maxLength={24}
                placeholder="e.g., Chloe or 小芽"
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError) setNameError('');
                }}
                className="w-full px-4 py-2.5 rounded-xl border border-[#DDD1BE] bg-[#FDF9F0] text-sm font-medium text-[#2B241D] focus:outline-none focus:border-[#3D7A5A]"
              />
              {nameError && <p className="text-xs text-[#B91C1C] mt-1.5 font-medium">{nameError}</p>}
            </div>

            {/* Age Selection */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <label className="text-xs font-semibold text-[#5C5045]">
                  Child’s Age (1–6 years)
                </label>
                <span className="text-xs font-medium text-[#3D7A5A] tabular-nums">
                  {selectedTierMeta.name} ({selectedTierMeta.nameZh}) ·{' '}
                  {selectedTierMeta.singaporeLimitMin} minutes/day limit
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setAge(n)}
                    className={`py-2.5 min-h-[42px] rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                      age === n
                        ? 'bg-[#3D7A5A] text-white border-[#3D7A5A]'
                        : 'bg-[#FDF9F0] text-[#2B241D] border-[#DDD1BE] hover:border-[#3D7A5A]'
                    }`}
                  >
                    Age {n}
                  </button>
                ))}
              </div>
              <p className="text-xs text-[#6E6155] mt-2">{selectedTierMeta.description}</p>
              {age === 1 && (
                <p className="text-xs text-[#2B5B41] bg-[#F4FAF6] border border-[#D4E9DB] rounded-xl px-3 py-2 mt-2 leading-relaxed">
                  Under 18 months (Singapore MOH/HPB): Screen-free play is best — all Age 1–2 games stay unlocked for parent co-play, and Songs includes a screen-down audio mode (护眼听歌模式).
                </p>
              )}
            </div>

            {/* Starting Game Language */}
            <div>
              <p className="text-xs font-semibold text-[#5C5045] mb-2">
                Starting Game Language (can switch anytime inside games)
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPreferredLang('en')}
                  className={`px-4 py-2.5 min-h-[42px] rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    preferredLang === 'en'
                      ? 'bg-[#2B241D] text-white border-[#2B241D]'
                      : 'bg-[#FDF9F0] text-[#5C5045] border-[#DDD1BE]'
                  }`}
                >
                  English Phonics &amp; Math
                </button>
                <button
                  type="button"
                  onClick={() => setPreferredLang('zh')}
                  className={`px-4 py-2.5 min-h-[42px] rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    preferredLang === 'zh'
                      ? 'bg-[#2B241D] text-white border-[#2B241D]'
                      : 'bg-[#FDF9F0] text-[#5C5045] border-[#DDD1BE]'
                  }`}
                >
                  中文识字与拼音 (Mandarin)
                </button>
              </div>
            </div>

            {/* Avatar Customization */}
            <div className="space-y-4 pt-2 border-t border-[#EFE6D7]">
              <div>
                <p className="text-xs font-semibold text-[#5C5045] mb-2">Choose Animal Avatar</p>
                <div className="flex flex-wrap gap-2">
                  {CHARACTERS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setAvatar({ ...avatar, character: c.id })}
                      className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer ${
                        avatar.character === c.id
                          ? 'bg-[#3D7A5A] text-white border-[#3D7A5A]'
                          : 'bg-[#FDF9F0] text-[#5C5045] border-[#E8DFD1]'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#5C5045] mb-2">Accessory</p>
                  <div className="flex flex-wrap gap-1.5">
                    {STARTER_ACCESSORIES.map((acc) => (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setAvatar({ ...avatar, accessory: acc.id })}
                        className={`px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer ${
                          avatar.accessory === acc.id
                            ? 'bg-[#E07A5F] text-white border-[#E07A5F]'
                            : 'bg-[#FDF9F0] text-[#5C5045] border-[#E8DFD1]'
                        }`}
                      >
                        {acc.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-[#5C5045] mb-2">Backdrop Color</p>
                  <div className="flex items-center gap-2">
                    {BACKDROPS.map((bg) => (
                      <button
                        key={bg}
                        type="button"
                        onClick={() => setAvatar({ ...avatar, backdropColor: bg })}
                        style={{ backgroundColor: bg }}
                        aria-label={`Backdrop ${bg}`}
                        className={`w-8 h-8 rounded-full border-2 cursor-pointer flex items-center justify-center ${
                          avatar.backdropColor === bg ? 'border-[#2B241D]' : 'border-[#E8DFD1]'
                        }`}
                      >
                        {avatar.backdropColor === bg && <Check className="w-3.5 h-3.5 text-[#2B241D]" />}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-[#5C5045] mb-2">Shirt Color</p>
                  <div className="flex items-center gap-2">
                    {SHIRTS.map((sh) => (
                      <button
                        key={sh}
                        type="button"
                        onClick={() => setAvatar({ ...avatar, shirtColor: sh })}
                        style={{ backgroundColor: sh }}
                        aria-label={`Shirt ${sh}`}
                        className={`w-8 h-8 rounded-full border-2 cursor-pointer flex items-center justify-center ${
                          avatar.shirtColor === sh ? 'border-[#2B241D]' : 'border-white'
                        }`}
                      >
                        {avatar.shirtColor === sh && <Check className="w-3.5 h-3.5 text-white" />}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Starter Pet Companion */}
            <div className="pt-2 border-t border-[#EFE6D7]">
              <p className="text-xs font-semibold text-[#5C5045] mb-2">
                Pick a Starter Pet Companion
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {STARTER_PETS.map((pet) => {
                  const selected = petId === pet.id;
                  return (
                    <button
                      key={pet.id}
                      type="button"
                      onClick={() => setPetId(pet.id)}
                      className={`p-3 rounded-xl border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#F4FAF6] border-[#3D7A5A] ring-2 ring-[#3D7A5A]/20'
                          : 'bg-[#FDF9F0] border-[#E8DFD1] hover:border-[#3D7A5A]'
                      }`}
                    >
                      {!brokenPetImgs[pet.id] ? (
                        <img
                          src={pet.imagePath}
                          alt={pet.name}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenPetImgs((prev) => ({ ...prev, [pet.id]: true }))
                          }
                          className="w-11 h-11 rounded-lg object-cover border border-[#E8DFD1] shrink-0"
                        />
                      ) : (
                        <span className="w-11 h-11 rounded-lg bg-white border border-[#E8DFD1] flex items-center justify-center text-xl shrink-0">
                          {pet.fallbackEmoji}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#2B241D] truncate">{pet.name}</p>
                        <p className="text-[11px] text-[#6E6155] truncate">{pet.species}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-[#EFE6D7] flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[#6E6155]">
                Ready for bilingual games, songs &amp; pet care
              </span>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-6 py-3 min-h-[46px] rounded-xl bg-[#3D7A5A] hover:bg-[#316348] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                Create Profile &amp; Start Games
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>

          {/* Right Column: Live Profile Preview & Existing Profiles */}
          <div className="lg:col-span-5 space-y-5">
            {/* Live Preview Card */}
            <div className="bg-white border border-[#E8DFD1] rounded-2xl p-5 sm:p-6 space-y-4">
              <p className="text-xs font-medium text-[#3D7A5A]">Live Profile Preview</p>

              <div className="flex items-center gap-4">
                <AvatarSvg avatar={avatar} size={88} />
                <div className="min-w-0">
                  <h3 className="font-display text-xl font-bold text-[#2B241D] truncate">
                    {name.trim() || 'Little Sprout'}
                  </h3>
                  <p className="text-xs text-[#5C5045] mt-0.5 tabular-nums">
                    Age {age} · {selectedTierMeta.name} ({selectedTierMeta.nameZh})
                  </p>
                  <p className="text-xs text-[#6E6155] mt-1">
                    {preferredLang === 'zh' ? '中文优先模式' : 'English Phonics First'} · Pet:{' '}
                    {selectedPetMeta.name}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-[#EFE6D7] flex items-center justify-between text-xs text-[#5C5045] tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#E07A5F]" />
                  Daily healthy limit
                </span>
                <span className="font-mono font-semibold text-[#2B241D]">
                  {selectedTierMeta.singaporeLimitMin} min / day
                </span>
              </div>
            </div>

            {/* Existing Family Profiles */}
            {existingChildren.length > 0 && (
              <div className="bg-[#FAF4E8] border border-[#E8DFD1] rounded-2xl p-5 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#2B241D]">
                    Or Continue With an Existing Profile
                  </h3>
                  <p className="text-xs text-[#6E6155] mt-0.5">
                    Tap any saved family profile to jump straight into games.
                  </p>
                </div>

                <div className="space-y-2.5">
                  {existingChildren.map((child) => (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => onSelectExistingChild(child.id, preferredLang)}
                      className="w-full p-3 rounded-xl bg-white border border-[#E8DFD1] hover:border-[#3D7A5A] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarSvg avatar={child.avatar} size={42} />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#2B241D] truncate">
                            {child.name}
                          </p>
                          <p className="text-xs text-[#6E6155] tabular-nums">
                            Age {child.age} · {child.stats.stars} stars · Pet: {child.pet.name}
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#3D7A5A] text-white text-xs font-semibold whitespace-nowrap shrink-0">
                        <Play className="w-3 h-3 fill-current" />
                        Start
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
