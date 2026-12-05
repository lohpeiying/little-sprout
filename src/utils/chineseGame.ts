import { WordEntry } from '../types';

const ZH_DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

export function toChineseNumber(n: number): string {
  if (n <= 10) return ZH_DIGITS[n] || `${n}`;
  if (n < 20) return `十${ZH_DIGITS[n - 10] || ''}`;
  if (n === 20) return '二十';
  return `${n}`;
}

export interface ChineseBubblePart {
  label: string;
  sub: string;
  sound: string;
}

export function getChineseParts(word: WordEntry): ChineseBubblePart[] {
  if (word.chineseParts && word.chineseParts.length > 0) {
    return word.chineseParts.map((char, idx) => ({
      label: char,
      sub: word.pinyinParts?.[idx] || '',
      sound: char,
    }));
  }

  const chars = Array.from(word.chinese);
  const syllables = word.pinyin.trim().split(/\s+/);

  if (chars.length >= 2) {
    return chars.map((ch, idx) => ({
      label: ch,
      sub: syllables[idx] || '',
      sound: ch,
    }));
  }

  // Single-character word: pair Pinyin reading bubble + Hanzi character bubble
  return [
    {
      label: word.pinyin,
      sub: '拼音',
      sound: word.chinese,
    },
    {
      label: word.chinese,
      sub: '汉字',
      sound: word.chinese,
    },
  ];
}

export function getChinesePuzzlePieces(word: WordEntry): string[] {
  const chars = Array.from(word.chinese);
  if (chars.length >= 2) {
    return chars;
  }
  const py = word.pinyin.trim();
  const initials = ['zh', 'ch', 'sh', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's', 'y', 'w'];
  for (const init of initials) {
    if (py.startsWith(init) && py.length > init.length) {
      return [init, py.slice(init.length)];
    }
  }
  if (py.length >= 2) {
    return [py[0], py.slice(1)];
  }
  return [word.pinyin, word.chinese];
}
