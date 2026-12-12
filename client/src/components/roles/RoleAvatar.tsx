import { useState } from 'react';
import {
  Crown,
  Crosshair,
  Eye,
  Flame,
  FlaskConical,
  Heart,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Users,
} from 'lucide-react';
import { ROLE_MAP } from '@shared/index';
import { getFactionMeta } from '../../utils/roleHelpers';

interface RoleAvatarProps {
  roleId: string;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'fill';
  className?: string;
}

export function RoleAvatar({ roleId, size = 'md', className = '' }: RoleAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const role = ROLE_MAP[roleId];
  const faction = role ? getFactionMeta(role.factionGroup) : undefined;
  const shouldRenderCustomImage = Boolean(role?.useCustomImage && !imgFailed);

  const sizeClass =
    size === 'sm'
      ? 'h-9 w-9'
      : size === 'lg'
        ? 'h-16 w-16'
        : size === 'xl'
          ? 'h-24 w-24'
          : size === 'fill'
            ? 'h-full w-full'
            : 'h-12 w-12';

  const iconSizeClass =
    size === 'sm'
      ? 'h-5 w-5'
      : size === 'lg'
        ? 'h-9 w-9'
        : size === 'xl'
          ? 'h-14 w-14'
          : size === 'fill'
            ? 'h-24 w-24'
            : 'h-6 w-6';

  const renderIcon = () => {
    if (!role) return <Users className={`${iconSizeClass}`} />;
    if (role.id === 'witch') return <FlaskConical className={`${iconSizeClass} text-purple-300`} />;
    if (role.id === 'hunter' || role.id === 'gunner' || role.id === 'beast_hunter')
      return <Crosshair className={`${iconSizeClass} text-amber-300`} />;
    if (role.id === 'mayor' || role.id === 'village_chief')
      return <Crown className={`${iconSizeClass} text-amber-300`} />;
    if (role.id === 'arsonist' || role.id === 'bomber')
      return <Flame className={`${iconSizeClass} text-orange-300`} />;
    if (role.id === 'cupid' || role.factionGroup === 'lovers')
      return <Heart className={`${iconSizeClass} text-pink-300`} />;
    if (role.factionGroup === 'werewolf') return <Skull className={`${iconSizeClass} text-red-300`} />;
    if (role.factionGroup === 'solo' || role.factionGroup === 'third_party')
      return <Swords className={`${iconSizeClass} text-purple-300`} />;
    if (role.factionGroup === 'special_random')
      return <Sparkles className={`${iconSizeClass} text-emerald-300`} />;
    if (
      role.id === 'seer' ||
      role.id === 'detective' ||
      role.id === 'fortune_teller' ||
      role.id === 'sheriff'
    )
      return <Eye className={`${iconSizeClass} text-sky-300`} />;
    if (
      role.id === 'bodyguard' ||
      role.id === 'doctor' ||
      role.id === 'jailer' ||
      role.id === 'night_watchman'
    )
      return <Shield className={`${iconSizeClass} text-cyan-300`} />;
    return <Users className={`${iconSizeClass} text-sky-200`} />;
  };

  return (
    <div
      className={`${sizeClass} relative shrink-0 overflow-hidden flex items-center justify-center ${
        size === 'fill' ? '' : 'rounded-xl border border-white/15 bg-slate-900/80'
      } ${className}`}
      style={{
        background:
          size === 'fill' && faction
            ? `radial-gradient(circle at center, ${faction.accentColor}26 0%, rgba(15,23,42,0.95) 75%)`
            : undefined,
        boxShadow:
          size !== 'fill' && faction ? `0 0 18px -6px ${faction.accentColor}` : undefined,
      }}
    >
      {role && shouldRenderCustomImage ? (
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
