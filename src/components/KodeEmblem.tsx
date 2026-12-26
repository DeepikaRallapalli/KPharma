import React from 'react';

interface KodeEmblemProps {
  size?: number;
  className?: string;
  variant?: 'ivory' | 'blue';
}

/**
 * Embossed Rooster-K emblem rendered strictly in Ivory (on dark blue) or Navy Blue (on ivory).
 */
export const KodeEmblem: React.FC<KodeEmblemProps> = ({
  size = 96,
  className = '',
  variant = 'ivory',
}) => {
  return (
    <img
      src="/assets/kode-logo.png"
      width={size}
      height={size}
      alt="KODE emblem"
      draggable={false}
      className={`object-contain select-none ${
        variant === 'blue' ? 'emblem-blue' : 'emblem-ivory'
      } ${className}`}
    />
  );
};
