import React from 'react';
import { AvatarConfig } from '../types';

interface AvatarSvgProps {
  avatar: AvatarConfig;
  size?: number;
  className?: string;
}

export const AvatarSvg: React.FC<AvatarSvgProps> = ({ avatar, size = 48, className = '' }) => {
  const { character, backdropColor, shirtColor, accessory } = avatar;

  const furColors: Record<AvatarConfig['character'], { main: string; inner: string; nose: string }> = {
    bunny: { main: '#FFF8F0', inner: '#F9C5BD', nose: '#E07A5F' },
    bear: { main: '#D4A373', inner: '#FAEDCD', nose: '#5C3D2E' },
    fox: { main: '#E07A5F', inner: '#FFF3E6', nose: '#2B241D' },
    panda: { main: '#FFFFFF', inner: '#2B241D', nose: '#2B241D' },
    duck: { main: '#FCD34D', inner: '#FEF3C7', nose: '#EA580C' },
  };

  const palette = furColors[character];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`shrink-0 rounded-full ${className}`}
      aria-hidden="true"
    >
      <circle cx="50" cy="50" r="49" fill={backdropColor} stroke="#E8DFD1" strokeWidth="2" />

      {/* Ears */}
      {character === 'bunny' && (
        <>
          <ellipse cx="36" cy="24" rx="8" ry="19" transform="rotate(-10 36 24)" fill={palette.main} stroke="#2B241D" strokeWidth="2" />
          <ellipse cx="36" cy="25" rx="4" ry="12" transform="rotate(-10 36 25)" fill={palette.inner} />
          <ellipse cx="64" cy="24" rx="8" ry="19" transform="rotate(10 64 24)" fill={palette.main} stroke="#2B241D" strokeWidth="2" />
          <ellipse cx="64" cy="25" rx="4" ry="12" transform="rotate(10 64 25)" fill={palette.inner} />
        </>
      )}
      {(character === 'bear' || character === 'panda') && (
        <>
          <circle cx="30" cy="30" r="11" fill={character === 'panda' ? '#2B241D' : palette.main} stroke="#2B241D" strokeWidth="2" />
          <circle cx="30" cy="30" r="5" fill={character === 'panda' ? '#4A4036' : palette.inner} />
          <circle cx="70" cy="30" r="11" fill={character === 'panda' ? '#2B241D' : palette.main} stroke="#2B241D" strokeWidth="2" />
          <circle cx="70" cy="30" r="5" fill={character === 'panda' ? '#4A4036' : palette.inner} />
        </>
      )}
      {character === 'fox' && (
        <>
          <polygon points="24,42 30,17 46,32" fill={palette.main} stroke="#2B241D" strokeWidth="2" strokeLinejoin="round" />
          <polygon points="76,42 70,17 54,32" fill={palette.main} stroke="#2B241D" strokeWidth="2" strokeLinejoin="round" />
        </>
      )}
      {character === 'duck' && (
        <path d="M46,20 Q50,10 55,19 Q60,13 58,23" fill={palette.main} stroke="#2B241D" strokeWidth="2" strokeLinecap="round" />
      )}

      {/* Shirt / Shoulders */}
      <path d="M22,94 C24,74 36,68 50,68 C64,68 76,74 78,94 Z" fill={shirtColor} stroke="#2B241D" strokeWidth="2" />

      {/* Scarf accessory */}
      {accessory === 'scarf' && (
        <path d="M31,69 Q50,79 69,69 L72,77 Q50,86 28,77 Z" fill="#F4A261" stroke="#2B241D" strokeWidth="1.8" />
      )}

      {/* Head */}
      <ellipse cx="50" cy="52" rx="25" ry="22" fill={palette.main} stroke="#2B241D" strokeWidth="2" />

      {/* Panda eye patches */}
      {character === 'panda' && (
        <>
          <ellipse cx="40" cy="50" rx="6" ry="7" transform="rotate(-15 40 50)" fill="#2B241D" />
          <ellipse cx="60" cy="50" rx="6" ry="7" transform="rotate(15 60 50)" fill="#2B241D" />
        </>
      )}

      {/* Cheeks */}
      <circle cx="34" cy="57" r="4" fill="#F4A29E" opacity="0.7" />
      <circle cx="66" cy="57" r="4" fill="#F4A29E" opacity="0.7" />

      {/* Eyes */}
      <circle cx="40" cy="50" r="2.8" fill={character === 'panda' ? '#FFFFFF' : '#2B241D'} />
      <circle cx="60" cy="50" r="2.8" fill={character === 'panda' ? '#FFFFFF' : '#2B241D'} />

      {/* Nose / Beak */}
      {character === 'duck' ? (
        <ellipse cx="50" cy="57" rx="8" ry="4.5" fill={palette.nose} stroke="#2B241D" strokeWidth="1.6" />
      ) : (
        <>
          <ellipse cx="50" cy="56" rx="4" ry="2.8" fill={palette.nose} />
          <path d="M45,61 Q50,65 55,61" fill="none" stroke="#2B241D" strokeWidth="2" strokeLinecap="round" />
        </>
      )}

      {/* Glasses */}
      {accessory === 'glasses' && (
        <g stroke="#2B241D" strokeWidth="2" fill="rgba(255,255,255,0.28)">
          <circle cx="40" cy="50" r="7.5" />
          <circle cx="60" cy="50" r="7.5" />
          <line x1="47.5" y1="50" x2="52.5" y2="50" />
        </g>
      )}

      {/* Crown */}
      {accessory === 'crown' && (
        <polygon
          points="36,30 39,17 46,24 50,15 54,24 61,17 64,30"
          fill="#FBBF24"
          stroke="#2B241D"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      )}

      {/* Flower */}
      {accessory === 'flower' && (
        <g transform="translate(67, 32)">
          <circle cx="0" cy="-5" r="4" fill="#F472B6" />
          <circle cx="5" cy="0" r="4" fill="#F472B6" />
          <circle cx="0" cy="5" r="4" fill="#F472B6" />
          <circle cx="-5" cy="0" r="4" fill="#F472B6" />
          <circle cx="0" cy="0" r="3" fill="#FBBF24" />
        </g>
      )}
    </svg>
  );
};
