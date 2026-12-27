import React from 'react';
import { Card, CardBody } from 'reactstrap';
import styles from './SummaryCard.module.scss';

export interface SummaryRowProps {
  children: React.ReactNode;
  className?: string;
}

export const SummaryRow: React.FC<SummaryRowProps> = ({
  children,
  className = '',
}) => <div className={`${styles.summaryRow} ${className}`.trim()}>{children}</div>;

export interface SummaryCardProps {
  label: React.ReactNode;
  value: React.ReactNode;
  active?: boolean;
  onClick?: () => void;
  className?: string;
  testId?: string;
}

const SummaryCard: React.FC<SummaryCardProps> = ({
  label,
  value,
  active = false,
  onClick,
  className = '',
  testId,
}) => {
  const isClickable = typeof onClick === 'function';
  return (
    <Card
      className={`${styles.summaryCard} ${
        isClickable ? styles.summaryCardClickable : ''
      } ${active ? styles.summaryCardActive : ''} ${className}`.trim()}
      onClick={onClick}
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      onKeyDown={
        isClickable
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      data-testid={testId}
    >
      <CardBody>
        <div className={styles.summaryLabel}>{label}</div>
        <div className={styles.summaryValue}>{value}</div>
      </CardBody>
    </Card>
  );
};

export default SummaryCard;
