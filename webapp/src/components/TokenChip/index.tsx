import React from 'react';
import styles from './TokenChip.module.scss';

export interface TokenChipProps {
  children: React.ReactNode;
  variant?: 'default' | 'utxo';
  title?: string;
  className?: string;
}

const TokenChip: React.FC<TokenChipProps> = ({
  children,
  variant = 'default',
  title,
  className = '',
}) => (
  <span
    className={`${
      variant === 'utxo' ? styles.utxoChip : styles.tokenChip
    } ${className}`.trim()}
    title={title}
  >
    {children}
  </span>
);

export interface TokenChipListProps {
  children: React.ReactNode;
  className?: string;
}

export const TokenChipList: React.FC<TokenChipListProps> = ({
  children,
  className = '',
}) => <div className={`${styles.tokenList} ${className}`.trim()}>{children}</div>;

export default TokenChip;
