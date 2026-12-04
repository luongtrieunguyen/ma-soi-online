import { useState } from 'react';
import { Eye, Heart, Shield, Skull, Sparkles, Swords, Users } from 'lucide-react';
import { ROLE_MAP } from '@shared/index';
import { getFactionMeta } from '../utils/roleHelpers';

interface RoleAvatarProps {
  roleId: string;
  size?: 'sm' | 'md' | 'lg';
}

export function RoleAvatar({ roleId, size = 'md' }: RoleAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const role = ROLE_MAP[roleId];
  const faction = role ? getFactionMeta(role.factionGroup) : undefined;

  const sizeClass =
    size === 'sm' ? 'h-9 w-9 text-xs' : size === 'lg' ? 'h-16 w-16 text-lg' : 'h-12 w-12 text-sm';

  const renderIcon = () => {
    if (!role) return <Users className="h-5 w-5" />;
    if (role.factionGroup === 'werewolf') return <Skull className="h-5 w-5 text-red-300" />;
    if (role.factionGroup === 'lovers') return <Heart className="h-5 w-5 text-pink-300" />;
    if (role.factionGroup === 'solo' || role.factionGroup === 'third_party')
      return <Swords className="h-5 w-5 text-purple-300" />;
    if (role.factionGroup === 'special_random')
      return <Sparkles className="h-5 w-5 text-emerald-300" />;
    if (role.id === 'seer' || role.id === 'detective' || role.id === 'fortune_teller')
      return <Eye className="h-5 w-5 text-sky-300" />;
    if (role.id === 'bodyguard' || role.id === 'doctor' || role.id === 'jailer')
      return <Shield className="h-5 w-5 text-cyan-300" />;
    return <Users className="h-5 w-5 text-sky-200" />;
  };

  return (
    <div
      className={`${sizeClass} relative shrink-0 overflow-hidden rounded-xl border border-white/15 bg-slate-900/80 flex items-center justify-center`}
      style={{
        boxShadow: faction ? `0 0 18px -6px ${faction.accentColor}` : undefined,
      }}
    >
      {role && !imgFailed ? (
        <img
          src={role.imagePath}
          alt={role.name}
          className="h-full w-full object-cover"
          onError={() => setImgFailed(true)}
        />
      ) : (
        renderIcon()
      )}
    </div>
  );
}
