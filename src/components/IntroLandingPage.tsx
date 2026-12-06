import React, { useState } from 'react';
import { ChildProfile } from '../types';
import { AGE_TIERS } from '../data/curriculum';
import { AvatarSvg } from './AvatarSvg';
import {
  ArrowRight,
  BookOpen,
  Camera,
  Clock,
  Heart,
  Music,
  Palette,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';

interface IntroLandingPageProps {
  existingChildren: ChildProfile[];
  activeChild: ChildProfile;
  onStartCreateProfile: () => void;
  onSelectChildAndPlay: (childId: string) => void;
}

const LEARNING_MODULES = [
  {
    num: '01',
    title: 'Words, Phonics & Math Play',
    titleZh: '双语识字、拼读与数学',
    description:
      'Tap interactive word bubbles broken down step-by-step with native English and Mandarin voices, write letters and Chinese strokes on grid canvases, and solve fresh math puzzles every round.',
    span: 'lg:col-span-2',
    icon: BookOpen,
    accent: 'text-[#3D7A5A]',
  },
  {
    num: '02',
    title: 'Bilingual Songs & Xylophone',
    titleZh: '中英文儿歌与木琴互动',
    description:
      'Listen to full songs first, sing along with English or Chinese teachers, tap an interactive 2D xylophone, and record keepsake singing clips.',
    span: 'lg:col-span-2',
    icon: Music,
    accent: 'text-[#E07A5F]',
  },
  {
    num: '03',
    title: 'Photo Discovery Explorer',
    titleZh: '拍照探索身边世界',
    description:
      'Snap everyday objects around the house to hear bilingual names, phonics breakdowns, and kid-friendly facts.',
    span: 'lg:col-span-1',
    icon: Camera,
    accent: 'text-[#3D7A5A]',
  },
  {
    num: '04',
    title: 'Off-Screen Stretch Breaks',
    titleZh: '护眼伸展与律动休息',
    description:
      'Guided movement routines and gentle eye-rest reminders encourage kids to step away and move their bodies.',
    span: 'lg:col-span-1',
    icon: Sparkles,
    accent: 'text-[#D97706]',
  },
  {
    num: '05',
    title: 'Virtual Pet Care Routines',
    titleZh: '宠物伙伴好习惯养成',
    description:
      'Care for Mochi, Pudding, or Biscuit through healthy meal schedules, hydration, and cozy room decorating.',
    span: 'lg:col-span-1',
    icon: Heart,
    accent: 'text-[#E07A5F]',
  },
  {
    num: '06',
    title: 'Story & Art Creation Studio',
    titleZh: '小小绘本与涂鸦工坊',
    description:
      'Draw on a tactile canvas and turn your child’s imagination into bilingual mini storybooks to save and replay.',
    span: 'lg:col-span-1',
    icon: Palette,
    accent: 'text-[#3D7A5A]',
  },
];

export const IntroLandingPage: React.FC<IntroLandingPageProps> = ({
  existingChildren,
  activeChild,
  onStartCreateProfile,
  onSelectChildAndPlay,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#FDF9F0] text-[#2B241D] flex flex-col">
      {/* 3-Zone Top Bar */}
      <header className="border-b border-[#E8DFD1] bg-[#FDF9F0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-[#2B241D] whitespace-nowrap shrink-0">
            Little Sprout Studio
          </span>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#5C5045]">
            <button
              type="button"
              onClick={() => scrollToSection('intro-features')}
              className="hover:text-[#2B241D] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Learning Studios
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('intro-ages')}
              className="hover:text-[#2B241D] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Age Levels
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('intro-parents')}
              className="hover:text-[#2B241D] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Screen-Time Care
            </button>
            <button
              type="button"
              onClick={onStartCreateProfile}
              className="hover:text-[#2B241D] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Create Profile
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={onStartCreateProfile}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#3D7A5A] hover:bg-[#316348] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Get Started
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Split Section */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-10 sm:pt-12 sm:pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-medium text-[#3D7A5A]">
                Bilingual English &amp; 中文 · Ages 1–6 · Mindful Daily Play
              </p>

              <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#2B241D] mt-3 leading-[1.1] text-balance">
                Gentle bilingual learning crafted for curious little sprouts.
              </h1>

              <p className="text-base text-[#5C5045] mt-4 leading-relaxed max-w-xl">
                Little Sprout Studio pairs tactile 2D word, writing, and math play with bilingual
                sing-along songs, photo discovery, pet routines, and built-in healthy daily screen
                limits for families.
              </p>

              <div className="flex flex-wrap items-center gap-3 mt-6">
                <button
                  type="button"
                  onClick={onStartCreateProfile}
                  className="inline-flex items-center gap-2 px-5 py-3 min-h-[46px] rounded-xl bg-[#3D7A5A] hover:bg-[#316348] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  Create Child Profile
                  <ArrowRight className="w-4 h-4" />
                </button>

                {existingChildren.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onSelectChildAndPlay(activeChild.id)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[46px] rounded-xl border border-[#DDD1BE] bg-white hover:bg-[#FAF4E8] text-[#2B241D] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <AvatarSvg avatar={activeChild.avatar} size={24} />
                    Play as {activeChild.name}
                  </button>
                )}
              </div>

              {existingChildren.length > 1 && (
                <div className="mt-5 pt-4 border-t border-[#EFE6D7] flex flex-wrap items-center gap-2.5">
                  <span className="text-xs font-medium text-[#7A6D61]">Saved profiles:</span>
                  {existingChildren.map((child) => (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => onSelectChildAndPlay(child.id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg bg-[#FAF4E8] border border-[#E8DFD1] hover:border-[#3D7A5A] text-xs font-semibold text-[#2B241D] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <AvatarSvg avatar={child.avatar} size={20} />
                      <span>{child.name}</span>
                      <span className="text-[#7A6D61] font-normal">· {child.age}y</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-6">
              {!heroImgFailed ? (
                <div className="w-full h-full min-h-[280px] sm:min-h-[360px] rounded-2xl overflow-hidden border border-[#E8DFD1] bg-[#FAF4E8]">
                  <img
                    src="/src/assets/images/intro_family_learning_1796563675927.jpg"
                    alt="Parent and young child learning together with wooden alphabet blocks, Mandarin picture cards, xylophone, and plush bunny"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div className="w-full h-full min-h-[280px] rounded-2xl border border-[#E8DFD1] bg-[#FAF4E8] flex flex-col items-center justify-center p-8 text-center">
                  <BookOpen className="w-12 h-12 text-[#3D7A5A] mb-3" />
                  <p className="font-display text-xl font-bold text-[#2B241D]">
                    Little Sprout Studio
                  </p>
                  <p className="text-sm text-[#5C5045] mt-1">
                    Warm Bilingual Play · English &amp; 中文 · Ages 1–6
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* 4-Column Key Summary Strip */}
          <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 border border-[#E8DFD1] bg-white rounded-2xl divide-y lg:divide-y-0 lg:divide-x divide-[#EFE6D7]">
            <div className="p-5">
              <p className="font-display text-2xl font-bold text-[#2B241D] tabular-nums">
                Ages 1–6
              </p>
              <p className="text-xs text-[#6E6155] mt-1">
                3 tailored developmental tiers from first words to early reading
              </p>
            </div>
            <div className="p-5">
              <p className="font-display text-2xl font-bold text-[#3D7A5A]">EN + 中文</p>
              <p className="text-xs text-[#6E6155] mt-1">
                Native English phonics &amp; Mandarin Pinyin voice guidance
              </p>
            </div>
            <div className="p-5">
              <p className="font-display text-2xl font-bold text-[#E07A5F] tabular-nums">
                10–20 min
              </p>
              <p className="text-xs text-[#6E6155] mt-1">
                Built-in daily screen limits &amp; stretch break prompts
              </p>
            </div>
            <div className="p-5">
              <p className="font-display text-2xl font-bold text-[#2B241D] tabular-nums">
                6 Studios
              </p>
              <p className="text-xs text-[#6E6155] mt-1">
                Words, math, songs, movement, real-world photo play &amp; art
              </p>
            </div>
          </div>
        </section>

        {/* Capabilities Bento Grid */}
        <section id="intro-features" className="border-t border-[#EFE6D7] bg-[#FAF4E8] py-12">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-[#3D7A5A]">Inside the Studio</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#2B241D] mt-1 text-balance">
                Six calm, hands-on worlds designed for early childhood.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {LEARNING_MODULES.map((mod) => {
                const Icon = mod.icon;
                return (
                  <div
                    key={mod.num}
                    className={`${mod.span} bg-white border border-[#E8DFD1] rounded-2xl p-5 flex flex-col justify-between`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="font-mono text-xs font-semibold text-[#7A6D61] tabular-nums">
                          {mod.num}
                        </span>
                        <Icon className={`w-4 h-4 ${mod.accent}`} />
                      </div>
                      <h3 className="text-lg font-semibold text-[#2B241D]">{mod.title}</h3>
                      <p className="text-xs font-medium text-[#3D7A5A] mt-0.5">{mod.titleZh}</p>
                      <p className="text-sm text-[#5C5045] mt-2.5 leading-relaxed">
                        {mod.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Age Levels & Parent Guardrails */}
        <section id="intro-ages" className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-10">
          <div>
            <div className="max-w-2xl mb-6">
              <p className="text-xs font-medium text-[#3D7A5A]">Curriculum Progression</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#2B241D] mt-1 text-balance">
                Matched automatically to your child’s age.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {AGE_TIERS.map((tier) => (
                <div
                  key={tier.id}
                  className="bg-white border border-[#E8DFD1] rounded-2xl p-5 space-y-2.5"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-lg font-semibold text-[#2B241D]">
                      {tier.name} · {tier.nameZh}
                    </h3>
                    <span className="font-mono text-xs font-semibold text-[#3D7A5A] tabular-nums">
                      {tier.agesLabel}
                    </span>
                  </div>
                  <p className="text-sm text-[#5C5045] leading-relaxed">{tier.description}</p>
                  <div className="pt-3 border-t border-[#EFE6D7] flex items-center gap-2 text-xs text-[#6E6155] tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-[#E07A5F] shrink-0" />
                    <span>Default {tier.singaporeLimitMin} min/day healthy play limit</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Parent Guardrails */}
          <div
            id="intro-parents"
            className="bg-white border border-[#E8DFD1] rounded-2xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
          >
            <div className="lg:col-span-8 space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#3D7A5A]">
                <ShieldCheck className="w-4 h-4" />
                <span>Parent Insights &amp; Healthy Screen-Time Guardrails</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-[#2B241D] text-balance">
                Designed to end sessions gently—not trap kids in endless loops.
              </h2>
              <p className="text-sm text-[#5C5045] leading-relaxed max-w-2xl">
                Aligned with Singapore MOH/HPB (Grow Well SG): under 1 hr/day of co-viewed
                educational play for 18 months–6 years, audio-only screen-down songs &amp; parent
                co-play tips for babies under 18 months, and reminders to avoid screens during meals
                or within 1 hour of bedtime.
              </p>
            </div>

            <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col gap-3 lg:items-end">
              <button
                type="button"
                onClick={onStartCreateProfile}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-xl bg-[#3D7A5A] hover:bg-[#316348] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                Set Up Profile &amp; Play
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#EFE6D7] bg-[#FAF4E8] py-5">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-xs text-[#7A6D61]">
          <span>Little Sprout Studio · Mindful Bilingual Play for Ages 1–6</span>
          <span>Step 1: Introduction · Step 2: Create Child Profile · Step 3: Start Games</span>
        </div>
      </footer>
    </div>
  );
};
