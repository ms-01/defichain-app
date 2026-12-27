import React from 'react';
import { useSelector } from 'react-redux';
import { NumericFormat } from 'react-number-format';
import { RootState } from '../../app/rootTypes';

export interface NumberMaskProps {
  value: string;
  defaultValue?: string | number;
}

const MASKED_PLACEHOLDER = '••••••••';

const NumberMask: React.FunctionComponent<NumberMaskProps> = (
  props: NumberMaskProps
) => {
  const hideBalances = useSelector(
    (state: RootState) => Boolean(state?.settings?.hideBalances)
  );

  if (hideBalances) {
    return <span data-testid='number-mask-hidden'>{MASKED_PLACEHOLDER}</span>;
  }

  return (
    <NumericFormat
      value={props.value.toString()}
      defaultValue={props.defaultValue ?? 0}
      displayType={'text'}
      thousandSeparator={true}
      valueIsNumericString={true}
    />
  );
};

export default NumberMask;
