import React from 'react';
import { getIcon } from '../../utils/utility';

interface TokenAvatarProps {
  symbol?: any;
  size?: string;
  textSizeRatio?: number;
}

const FALLBACK_COLORS = [
  '#ff00af',
  '#5e43f3',
  '#00a2ff',
  '#10b981',
  '#f59e0b',
  '#6366f1',
  '#ec4899',
];

const pickColor = (label: string): string => {
  let hash = 0;
  for (let i = 0; i < label.length; i += 1) {
    hash = (hash * 31 + label.charCodeAt(i)) | 0;
  }
  return FALLBACK_COLORS[Math.abs(hash) % FALLBACK_COLORS.length];
};

const getInitials = (symbol?: string): string => {
  if (!symbol) return '?';
  const clean = String(symbol).trim();
  const parts = clean.split(/[\s\-_]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
};

const TokenAvatar: React.FC<TokenAvatarProps> = ({
  symbol,
  size = '24px',
  textSizeRatio = 3,
}) => {
  const data = getIcon(symbol);
  const label = symbol ? String(symbol) : '';
  const px = parseFloat(size) || 24;
  const fontSize = Math.max(8, Math.round(px / textSizeRatio));

  if (data) {
    return (
      <img
        src={data}
        alt={label}
        width={px}
        height={px}
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          objectFit: 'cover',
          display: 'inline-block',
          verticalAlign: 'middle',
        }}
      />
    );
  }

  return (
    <span
      role='img'
      aria-label={label}
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        backgroundColor: pickColor(label),
        color: '#ffffff',
        fontSize: `${fontSize}px`,
        fontWeight: 600,
        lineHeight: 1,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        verticalAlign: 'middle',
        userSelect: 'none',
      }}
    >
      {getInitials(label)}
    </span>
  );
};

export default TokenAvatar;
