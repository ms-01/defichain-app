import React from 'react';

interface LoaderProps {
  size?: number;
  color?: string;
  className?: string;
  borderSize?: number;
}

const Loader: React.FunctionComponent<LoaderProps> = ({
  size = 28,
  color = '#666666',
  className = '',
  borderSize = 4,
}) => (
  <div className={className}>
    <span
      role='status'
      aria-label='Loading'
      className='spinner-border'
      style={{
        width: size,
        height: size,
        borderWidth: borderSize,
        color,
      }}
    />
  </div>
);

export default Loader;
