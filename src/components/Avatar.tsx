import { useState } from 'react';
import { getInitials } from '../lib/imageUtils';

interface AvatarProps {
  src?: string | null;
  name?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  ring?: boolean;
  className?: string;
}

export function Avatar({
  src,
  name = 'Friend',
  size = 'md',
  ring = false,
  className = '',
}: AvatarProps) {
  const [imgError, setImgError] = useState(false);

  const sizeMap = {
    sm: 'h-9 w-9 text-xs',
    md: 'h-12 w-12 text-sm',
    lg: 'h-20 w-20 text-xl',
    xl: 'h-28 w-28 text-2xl',
  };

  const showImage = Boolean(src) && !imgError;

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full ${
        ring ? 'bg-brand-gradient p-[2.5px] shadow-brand-glow' : ''
      } ${className}`}
    >
      <div
        className={`${sizeMap[size]} flex items-center justify-center overflow-hidden rounded-full bg-brand-gradient font-display font-bold text-white select-none ${
          ring ? 'ring-2 ring-[#F6F6FA] dark:ring-[#0B0B12]' : ''
        }`}
      >
        {showImage ? (
          <img
            src={src ?? undefined}
            alt={`${name}'s avatar`}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <span>{getInitials(name)}</span>
        )}
      </div>
    </div>
  );
}
