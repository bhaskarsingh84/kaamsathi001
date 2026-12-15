import { useState } from 'react';

interface UserAvatarProps {
  name: string;
  photoUrl?: string;
  fallbackEmoji?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'w-5 h-5 text-[10px] rounded-md',
  sm: 'w-8 h-8 text-xs rounded-lg',
  md: 'w-12 h-12 text-lg rounded-xl',
  lg: 'w-14 h-14 text-2xl rounded-xl',
};

export function UserAvatar({
  name,
  photoUrl,
  fallbackEmoji,
  size = 'md',
  className = '',
}: UserAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const trimmedUrl = (photoUrl || '').trim();
  const initials = (name || 'K')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'K';

  if (trimmedUrl && !imgFailed) {
    return (
      <img
        src={trimmedUrl}
        alt={`${name} profile`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${SIZE_CLASSES[size]} object-cover border border-[#e5e6df] bg-[#f0eee8] shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${SIZE_CLASSES[size]} bg-[#f0eee8] border border-[#e5e6df] text-[#172b26] font-bold grid place-items-center shrink-0 ${className}`}
    >
      {fallbackEmoji || initials}
    </div>
  );
}
