import React from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '../../app/rootTypes';

export interface AddressMaskProps {
  value: string;
  className?: string;
}

const MASKED_ADDRESS = '••••••••••••••••';

const AddressMask: React.FunctionComponent<AddressMaskProps> = ({
  value,
  className,
}) => {
  const hideBalances = useSelector(
    (state: RootState) => Boolean(state?.settings?.hideBalances)
  );

  if (hideBalances) {
    return (
      <span className={className} data-testid='address-mask-hidden'>
        {MASKED_ADDRESS}
      </span>
    );
  }

  return <span className={className}>{value}</span>;
};

export default AddressMask;
