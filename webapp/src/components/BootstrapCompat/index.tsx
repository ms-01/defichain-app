import React from 'react';
import { Input, Label } from 'reactstrap';

export interface InputGroupAddonProps {
  addonType?: 'prepend' | 'append';
  className?: string;
  children?: React.ReactNode;
}

/**
 * Bootstrap 5 dropped InputGroupAddon; children render directly inside InputGroup.
 */
export const InputGroupAddon: React.FC<InputGroupAddonProps> = ({ children }) => (
  <>{children}</>
);

export interface CustomInputProps {
  id: string;
  name?: string;
  type: 'checkbox' | 'radio' | 'switch' | 'select' | 'file' | 'range';
  label?: React.ReactNode;
  checked?: boolean;
  disabled?: boolean;
  className?: string;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  value?: any;
  children?: React.ReactNode;
  [key: string]: any;
}

/**
 * Bootstrap 5 replacement for removed reactstrap CustomInput.
 */
export const CustomInput: React.FC<CustomInputProps> = ({
  id,
  type,
  label,
  className = '',
  children,
  ...rest
}) => {
  if (type === 'switch') {
    return (
      <div className={`form-check form-switch ${className}`.trim()}>
        <Input id={id} type='checkbox' role='switch' {...rest} />
        {label && (
          <Label check htmlFor={id} className='form-check-label'>
            {label}
          </Label>
        )}
      </div>
    );
  }
  if (type === 'checkbox' || type === 'radio') {
    return (
      <div className={`form-check ${className}`.trim()}>
        <Input id={id} type={type} {...rest} />
        {label && (
          <Label check htmlFor={id} className='form-check-label'>
            {label}
          </Label>
        )}
      </div>
    );
  }
  return (
    <Input id={id} type={type as any} className={className} {...rest}>
      {children}
    </Input>
  );
};
