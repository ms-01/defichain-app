import React from 'react';

interface EllipsisTextProps {
  text?: string;
  length: number | string;
  tail?: string;
  tailClassName?: string;
}

const EllipsisText: React.FC<EllipsisTextProps> = ({
  text = '',
  length,
  tail = '...',
  tailClassName = 'more',
}) => {
  const maxLen = typeof length === 'string' ? parseInt(length, 10) : length;
  if (!text || text.length <= maxLen || maxLen < 0) {
    return <span>{text}</span>;
  }
  const endPos = Math.max(0, maxLen - tail.length);
  return (
    <span title={text}>
      {text.slice(0, endPos)}
      <span className={tailClassName}>{tail}</span>
    </span>
  );
};

export default EllipsisText;
