import React from 'react';
import { Button } from 'reactstrap';
import { MdContentCopy } from 'react-icons/md';

interface CopyToClipboardProps {
  value: string;
  size?: string;
  link?: string;
  class?: string;
  handleCopy: () => void;
}

const CopyToClipboard: React.FunctionComponent<CopyToClipboardProps> = (
  props: CopyToClipboardProps
) => {
  const onCopy = async () => {
    const text = props.value ?? '';
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const el = document.createElement('textarea');
        el.value = text;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
    } catch {
      // still notify caller so UI feedback remains consistent
    }
    props.handleCopy?.();
  };

  return (
    <Button
      color={props.link || 'link'}
      size={props.size || 'sm'}
      className={props.class || 'padless ml-2'}
      onClick={onCopy}
    >
      <MdContentCopy />
    </Button>
  );
};

export default CopyToClipboard;
