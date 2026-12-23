import React from 'react';
import { NumericFormat } from 'react-number-format';

export interface NumberMaskProps {
  value: string;
  defaultValue?: string | number;
}

const NumberMask: React.FunctionComponent<NumberMaskProps> = (
  props: NumberMaskProps
) => {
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
