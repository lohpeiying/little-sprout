import React, { useState } from 'react';
import { AgeTierId, AvatarConfig, ChildProfile, PetState } from '../types';
import { PET_CATALOG } from '../data/curriculum';
import { AvatarSvg } from './AvatarSvg';
import { Trash2, X } from 'lucide-react';

export interface ProfileModalSavePayload {
  name: string;
  age: number;
  ageTier: AgeTierId;
  avatar: AvatarConfig;
  petId: PetState['petId'];
}

interface AvatarCustomizerModalProps {
  mode?: 'edit' | 'create';
  child?: ChildProfile;
  canDelete?: boolean;
  onSave: (updates: ProfileModalSavePayload) => void;
  onDelete?: () => void;
  onClose: () => void;
}

const CHARACTERS: { id: AvatarConfig['character']; label: string }[] = [
  { id: 'bunny', label: 'Bunny' },
  { id: 'bear', label: 'Bear' },
  { id: 'fox', label: 'Fox' },
  { id: 'panda', label: 'Panda' },
  { id: 'duck', label: 'Duckling' },
];

const ACCESSORIES: { id: AvatarConfig['accessory']; label: string; minStars: number }[] = [
  { id: 'none', label: 'None', minStars: 0 },
  { id: 'flower', label: 'Flower', minStars: 0 },
  { id: 'glasses', label: 'Glasses', minStars: 0 },
  { id: 'scarf', label: 'Cozy Scarf', minStars: 15 },
  { id: 'crown', label: 'Star Crown', minStars: 30 },
];

const STARTER_PETS: { id: PetState['petId']; name: string; species: string }[] = [
  { id: 'mochi', name: PET_CATALOG.mochi.name, species: PET_CATALOG.mochi.species },
  { id: 'pudding', name: PET_CATALOG.pudding.name, species: PET_CATALOG.pudding.species },
  { id: 'biscuit', name: PET_CATALOG.biscuit.name, species: PET_CATALOG.biscuit.species },
];

const BACKDROPS = ['#FDE8D7', '#E1EFE6', '#E0F2FE', '#FEF3C7', '#FCE7F3'];
const SHIRTS = ['#E07A5F', '#3D7A5A', '#0284C7', '#D97706', '#7C3AED'];

const DEFAULT_AVATAR: AvatarConfig = {
  character: 'fox',
  backdropColor: '#E1EFE6',
  shirtColor: '#3D7A5A',
  accessory: 'none',
};

export const AvatarCustomizerModal: React.FC<AvatarCustomizerModalProps> = ({
  mode = 'edit',
  child,
  canDelete = false,
  onSave,
  onDelete,
  onClose,
}) => {
  const isCreate = mode === 'create' || !child;
  const [name, setName] = useState(isCreate ? '' : child.name);
  const [age, setAge] = useState(isCreate ? 3 : child.age);
  const [avatar, setAvatar] = useState<AvatarConfig>(isCreate ? DEFAULT_AVATAR : child.avatar);
  const [petId, setPetId] = useState<PetState['petId']>(isCreate ? 'mochi' : child.pet.petId);
  const [nameError, setNameError] = useState('');
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const currentStars = isCreate ? 0 : child.stats.stars;

  const computeTier = (numAge: number): AgeTierId => {
    if (numAge <= 2) return '1-2';
    if (numAge <= 4) return '3-4';
    return '5-6';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (isCreate && !trimmed) {
      setNameError('Please enter a name for the child profile.');
      return;
    }
    onSave({
      name: trimmed || (child ? child.name : 'Sprout'),
      age,
      ageTier: computeTier(age),
      avatar,
      petId,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#2B241D]/45 flex items-center justify-center p-4">
      <div className="bg-white border border-[#E8DFD1] rounded-2xl w-full max-w-lg p-5 sm:p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-[#2B241D]">
            {isCreate ? 'Add New Child Profile' : 'Customize Child Profile & Avatar'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#6E6155] hover:bg-[#F7F1E5] cursor-pointer"
            aria-label="Close profile dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center gap-4 bg-[#FDF9F0] border border-[#E8DFD1] rounded-2xl p-4">
            <AvatarSvg avatar={avatar} size={84} />
            <div>
              <p className="text-base font-semibold text-[#2B241D]">
                {name.trim() || (isCreate ? 'New Child' : child.name)}
              </p>
              <p className="text-xs text-[#6E6155] tabular-nums">
                Age {age} · {computeTier(age)} Tier · {currentStars} stars earned
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#5C5045] mb-1">Child’s Name</label>
              <input
                type="text"
                value={name}
                placeholder={isCreate ? 'e.g., Chloe' : undefined}
                maxLength={24}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError) setNameError('');
                }}
                className="w-full px-3 py-2 rounded-xl border border-[#DDD1BE] bg-[#FDF9F0] text-sm"
              />
              {nameError && <p className="text-xs text-[#B91C1C] mt-1">{nameError}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5C5045] mb-1">Age (1–6 years)</label>
              <select
                value={age}
                onChange={(e) => setAge(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-[#DDD1BE] bg-[#FDF9F0] text-sm"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? 'year' : 'years'} old
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-[#5C5045] mb-1.5">Animal Character</p>
            <div className="flex flex-wrap gap-2">
              {CHARACTERS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setAvatar({ ...avatar, character: c.id })}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer ${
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

          {isCreate && (
            <div>
              <p className="text-xs font-medium text-[#5C5045] mb-1.5">Starter Pet Companion</p>
              <div className="flex flex-wrap gap-2">
                {STARTER_PETS.map((pet) => (
                  <button
                    key={pet.id}
                    type="button"
                    onClick={() => setPetId(pet.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer ${
                      petId === pet.id
                        ? 'bg-[#3D7A5A] text-white border-[#3D7A5A]'
                        : 'bg-[#FDF9F0] text-[#5C5045] border-[#E8DFD1]'
                    }`}
                  >
                    {pet.name} ({pet.species.split(' ').pop()})
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="text-xs font-medium text-[#5C5045] mb-1.5">
              Accessory (unlock more by earning stars!)
            </p>
            <div className="flex flex-wrap gap-2">
              {ACCESSORIES.map((acc) => {
                const locked = currentStars < acc.minStars;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    disabled={locked}
                    onClick={() => setAvatar({ ...avatar, accessory: acc.id })}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 ${
                      avatar.accessory === acc.id
                        ? 'bg-[#E07A5F] text-white border-[#E07A5F]'
                        : 'bg-[#FDF9F0] text-[#5C5045] border-[#E8DFD1]'
                    }`}
                  >
                    {acc.label} {locked ? `(${acc.minStars}★)` : ''}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs font-medium text-[#5C5045] mb-1.5">Backdrop</p>
              <div className="flex gap-2">
                {BACKDROPS.map((bg) => (
                  <button
                    key={bg}
                    type="button"
                    onClick={() => setAvatar({ ...avatar, backdropColor: bg })}
                    style={{ backgroundColor: bg }}
                    aria-label={`Backdrop ${bg}`}
                    className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                      avatar.backdropColor === bg ? 'border-[#2B241D]' : 'border-[#E8DFD1]'
                    }`}
                  />
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-medium text-[#5C5045] mb-1.5">Shirt Color</p>
              <div className="flex gap-2">
                {SHIRTS.map((sh) => (
                  <button
                    key={sh}
                    type="button"
                    onClick={() => setAvatar({ ...avatar, shirtColor: sh })}
                    style={{ backgroundColor: sh }}
                    aria-label={`Shirt ${sh}`}
                    className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                      avatar.shirtColor === sh ? 'border-[#2B241D]' : 'border-white'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#EFE6D7]">
            <div>
              {!isCreate && canDelete && onDelete && (
                confirmingDelete ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-[#991B1B]">
                      Delete {child.name}?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onDelete();
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingDelete(false)}
                      className="px-2.5 py-1.5 rounded-xl border border-[#DDD1BE] text-xs font-semibold text-[#5C5045] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Keep
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-xs font-semibold text-[#991B1B] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Profile
                  </button>
                )
              )}
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-[#DDD1BE] text-xs font-semibold text-[#5C5045] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#3D7A5A] hover:bg-[#316348] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isCreate ? 'Create Profile' : 'Save Profile'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
