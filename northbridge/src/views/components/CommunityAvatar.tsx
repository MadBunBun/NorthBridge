import React, { useState } from 'react';

const AVATAR_COLORS = [
  '#6366f1',
  '#ec4899',
  '#f59e0b',
  '#10b981',
  '#3b82f6',
  '#8b5cf6',
  '#14b8a6',
];

const getAvatarColor = (name: string): string => {
  if (!name) return AVATAR_COLORS[0];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
};

const getAuthorInitials = (name: string): string => {
  if (!name) return '?';
  const trimmed = name.trim();
  const parts = trimmed.split(/\s+/);
  if (parts.length >= 2 && parts[0][0] && parts[parts.length - 1][0]) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return trimmed.slice(0, 2).toUpperCase();
};

interface CommunityAvatarProps {
  author: string;
  avatarUrl?: string | null;
  size?: number;
  className?: string;
}

export const CommunityAvatar: React.FC<CommunityAvatarProps> = ({
  author,
  avatarUrl,
  size = 24,
  className = '',
}) => {
  const [loadFailed, setLoadFailed] = useState(false);
  const initials = getAuthorInitials(author);
  const bgColor = getAvatarColor(author);

  const style: React.CSSProperties = {
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: '50%',
    flexShrink: 0,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    fontSize: `${Math.max(9, Math.round(size * 0.42))}px`,
    fontWeight: 700,
    lineHeight: 1,
    color: '#ffffff',
    userSelect: 'none',
  };

  if (avatarUrl && !loadFailed) {
    return (
      <img
        src={avatarUrl}
        alt={author}
        className={`avatar avatar-img ${className}`}
        style={{
          ...style,
          objectFit: 'cover',
          border: '1px solid rgba(255, 255, 255, 0.2)',
        }}
        onError={() => setLoadFailed(true)}
      />
    );
  }

  return (
    <span
      className={`avatar avatar-initials ${className}`}
      style={{
        ...style,
        background: bgColor,
      }}
      title={author}
    >
      {initials}
    </span>
  );
};
