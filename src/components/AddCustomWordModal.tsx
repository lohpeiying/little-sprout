import React, { useState } from 'react';
import { AgeTierId, GameLanguage, WordEntry, WordThemeId } from '../types';
import { WORD_THEMES } from '../data/curriculum';
import { Plus, X } from 'lucide-react';

interface AddCustomWordModalProps {
  defaultTier: AgeTierId;
  lang: GameLanguage;
  onAdd: (word: WordEntry) => void;
  onClose: () => void;
}

const PRESET_EMOJIS = ['🌟', '🧸', '🍜', '🧁', '🐶', '🚲', '🌈', '🦁', '🍉', '📖', '🌸', '❤️'];

function autoPhonicsSplit(word: string): string[] {
  const clean = word.trim().toUpperCase().replace(/[^A-Z]/g, '');
  if (!clean) return ['WORD'];
  if (clean.length <= 3) return [clean];
  const mid = Math.ceil(clean.length / 2);
  return [clean.slice(0, mid), clean.slice(mid)];
}

export const AddCustomWordModal: React.FC<AddCustomWordModalProps> = ({
  defaultTier,
  lang,
  onAdd,
  onClose,
}) => {
  const isZh = lang === 'zh';
  const [english, setEnglish] = useState('');
  const [phonicsInput, setPhonicsInput] = useState('');
  const [chinese, setChinese] = useState('');
  const [pinyin, setPinyin] = useState('');
  const [ageTier, setAgeTier] = useState<AgeTierId>(defaultTier);
  const [category, setCategory] = useState<'english' | 'chinese' | 'number'>(
    isZh ? 'chinese' : 'english'
  );
  const [theme, setTheme] = useState<WordThemeId>('mom');
  const [emoji, setEmoji] = useState('🌟');
  const [sceneTheme, setSceneTheme] = useState<WordEntry['sceneTheme']>('meadow');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEn = english.trim().toUpperCase();
    const cleanZh = chinese.trim();
    if (!cleanEn || !cleanZh) {
      setError(
        isZh
          ? '请填写英文单词和对应中文汉字。'
          : 'Please enter both an English word and a Chinese word.'
      );
      return;
    }

    const parts = phonicsInput.trim()
      ? phonicsInput
          .split(/[-,\s]+/)
          .map((p) => p.trim().toUpperCase())
          .filter(Boolean)
      : autoPhonicsSplit(cleanEn);

    const newWord: WordEntry = {
      id: `mom-${Date.now()}`,
      ageTier,
      category,
      theme,
      isCustom: true,
      english: cleanEn,
      phonicsParts: parts,
      phonicsSounds: parts.map((p) => p.toLowerCase()),
      chinese: cleanZh,
      pinyin: pinyin.trim() || cleanZh,
      emoji: emoji.trim() || '🌟',
      sceneTheme,
      color: '#E07A5F',
      promptEn: `Tap and sound out ${parts.map((p) => p.toLowerCase()).join(', ')} — ${cleanEn.toLowerCase()}!`,
      promptZh: `点一点泡泡，跟我读 ${cleanZh}！`,
    };

    onAdd(newWord);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#2B241D]/45 flex items-center justify-center p-4">
      <div className="bg-white border border-[#E8DFD1] rounded-2xl w-full max-w-lg p-5 sm:p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-semibold text-[#2B241D]">
              {isZh ? '添加妈妈自制识字卡' : 'Add Mom’s Custom Word Card'}
            </h3>
            <p className="text-xs text-[#6E6155]">
              {isZh
                ? '创建宝宝专属的双语识字与拼音卡片，可立即在画布和拼图中使用。'
                : 'Create a custom bilingual word card for any age tier and practice it right away.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#6E6155] hover:bg-[#F7F1E5] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#5C5045] mb-1">
                {isZh ? '英文单词 *' : 'English Word *'}
              </label>
              <input
                type="text"
                value={english}
                onChange={(e) => {
                  setEnglish(e.target.value);
                  if (error) setError('');
                }}
                placeholder="e.g., DADDY"
                maxLength={20}
                className="w-full px-3 py-2 rounded-xl border border-[#DDD1BE] bg-[#FDF9F0] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C5045] mb-1">
                {isZh ? '自然拼读拆分 (选填)' : 'Phonics Breakdown (optional)'}
              </label>
              <input
                type="text"
                value={phonicsInput}
                onChange={(e) => setPhonicsInput(e.target.value)}
                placeholder="e.g., DAD-DY"
                maxLength={28}
                className="w-full px-3 py-2 rounded-xl border border-[#DDD1BE] bg-[#FDF9F0] text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#5C5045] mb-1">
                {isZh ? '中文词语 *' : 'Chinese Word *'}
              </label>
              <input
                type="text"
                value={chinese}
                onChange={(e) => {
                  setChinese(e.target.value);
                  if (error) setError('');
                }}
                placeholder="例如：爸爸"
                maxLength={10}
                className="w-full px-3 py-2 rounded-xl border border-[#DDD1BE] bg-[#FDF9F0] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C5045] mb-1">
                {isZh ? '汉语拼音 (空格隔开)' : 'Pinyin (space-separated)'}
              </label>
              <input
                type="text"
                value={pinyin}
                onChange={(e) => setPinyin(e.target.value)}
                placeholder="bà ba"
                maxLength={32}
                className="w-full px-3 py-2 rounded-xl border border-[#DDD1BE] bg-[#FDF9F0] text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#5C5045] mb-1">
                {isZh ? '适合年龄' : 'Age Level'}
              </label>
              <select
                value={ageTier}
                onChange={(e) => setAgeTier(e.target.value as AgeTierId)}
                className="w-full px-3 py-2 rounded-xl border border-[#DDD1BE] bg-[#FDF9F0] text-xs font-medium"
              >
                <option value="1-2">Ages 1–2</option>
                <option value="3-4">Ages 3–4</option>
                <option value="5-6">Ages 5–6</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C5045] mb-1">
                {isZh ? '主题分类' : 'Theme Pack'}
              </label>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value as WordThemeId)}
                className="w-full px-3 py-2 rounded-xl border border-[#DDD1BE] bg-[#FDF9F0] text-xs font-medium"
              >
                {WORD_THEMES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {isZh ? t.labelZh : t.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-medium text-[#5C5045] mb-1">
                {isZh ? '画布背景' : 'Scene'}
              </label>
              <select
                value={sceneTheme}
                onChange={(e) => setSceneTheme(e.target.value as WordEntry['sceneTheme'])}
                className="w-full px-3 py-2 rounded-xl border border-[#DDD1BE] bg-[#FDF9F0] text-xs font-medium"
              >
                <option value="meadow">Meadow</option>
                <option value="sky">Sky</option>
                <option value="kitchen">Kitchen</option>
                <option value="forest">Forest</option>
                <option value="ocean">Ocean</option>
              </select>
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-[#5C5045] mb-1.5">
              {isZh ? '卡片图标 Emoji' : 'Card Icon'}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {PRESET_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setEmoji(em)}
                  className={`w-9 h-9 rounded-xl border text-lg flex items-center justify-center cursor-pointer ${
                    emoji === em
                      ? 'bg-[#EAF4EE] border-[#3D7A5A] ring-2 ring-[#3D7A5A]/20'
                      : 'bg-[#FDF9F0] border-[#E8DFD1]'
                  }`}
                >
                  {em}
                </button>
              ))}
              <input
                type="text"
                value={emoji}
                onChange={(e) => setEmoji(e.target.value)}
                maxLength={4}
                aria-label="Custom emoji"
                className="w-12 h-9 px-2 text-center rounded-xl border border-[#DDD1BE] bg-[#FDF9F0] text-base"
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-[#5C5045] mb-1">
              {isZh ? '语言侧重' : 'Primary Category'}
            </p>
            <div className="flex gap-2">
              {(
                [
                  { id: 'english', label: isZh ? '英文拼读' : 'English' },
                  { id: 'chinese', label: isZh ? '中文识字' : '中文 Chinese' },
                  { id: 'number', label: isZh ? '数字' : 'Number' },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                    category === c.id
                      ? 'bg-[#2B241D] text-white border-[#2B241D]'
                      : 'bg-[#FDF9F0] text-[#5C5045] border-[#E8DFD1]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {error && <p className="text-xs text-[#B91C1C] font-medium">{error}</p>}

          <div className="flex justify-end gap-2 pt-3 border-t border-[#EFE6D7]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#DDD1BE] text-xs font-semibold text-[#5C5045] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isZh ? '取消' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#3D7A5A] hover:bg-[#316348] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {isZh ? '保存识字卡' : 'Save Word Card'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
