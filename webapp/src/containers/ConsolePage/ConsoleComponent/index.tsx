import React, { useEffect, useRef, useState } from 'react';
import cloneDeep from 'lodash/cloneDeep';
import isEmpty from 'lodash/isEmpty';
import { connect, useSelector } from 'react-redux';
import {
  fetchDataForQueryRequest,
  resetDataForQuery,
  storeCliLog,
} from '../reducer';
import {
  CONSOLE_PROMPT_LABEL,
  BITCOIN_CLI_REGEX,
  DEFI_CLI_TEXT,
} from '../../../constants';
import './console.scss';
import { WalletMap } from '@defi_types/walletMap';
import { RootState } from '../../../app/rootTypes';

interface LogEntry {
  label: string;
  command: string;
  message: string[];
}

interface EchoConsoleProps {
  fetchDataForQueryRequest: (query: string) => void;
  resetDataForQuery: () => void;
  storeCliLog: (logState: any) => void;
  cliLog: any;
  isLoading: boolean;
  result: string | number | any[];
  isError: string;
  walletMap: WalletMap;
}

const EchoConsole: React.FunctionComponent<EchoConsoleProps> = (
  props: EchoConsoleProps
) => {
  const {
    fetchDataForQueryRequest,
    resetDataForQuery,
    storeCliLog,
    isLoading,
    result,
    isError,
    cliLog,
    walletMap,
  } = props;
  const { nodeVersion } = useSelector((state: RootState) => state.app);
  const [showConsoleResults, setShowConsoleResults] = useState(false);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [input, setInput] = useState('');
  const [focused, setFocused] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    resetDataForQuery();
    if (!isEmpty(cliLog)) {
      if (Array.isArray(cliLog.log) && cliLog.log.length > 0) {
        setLog(cloneDeep(cliLog.log));
      }
      if (Array.isArray(cliLog.history) && cliLog.history.length > 0) {
        setHistory(cloneDeep(cliLog.history));
      }
    }
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [log]);

  useEffect(() => {
    if (isLoading || !showConsoleResults) return;
    let toPrintData: string | undefined;
    if (!isError) {
      if (result !== undefined) {
        toPrintData =
          typeof result === 'string' ? result : JSON.stringify(result, null, 2);
      }
    } else {
      toPrintData = isError;
    }
    if (!toPrintData) return;

    const updatedText = toPrintData.replace(BITCOIN_CLI_REGEX, DEFI_CLI_TEXT);
    setLog((prev) => {
      const next = [...prev];
      if (next.length > 0) {
        const last = { ...next[next.length - 1] };
        last.message = [...last.message, updatedText];
        next[next.length - 1] = last;
      } else {
        next.push({ label: '', command: '', message: [updatedText] });
      }
      storeCliLog(cloneDeep({ log: next, history }));
      return next;
    });
  }, [isLoading, result, isError]);

  const submitCommand = () => {
    const text = input;
    setInput('');
    setHistoryIndex(-1);
    const nextHistory = text.trim() ? [text, ...history] : history;
    setHistory(nextHistory);

    if (text === 'clear') {
      setLog([]);
      storeCliLog(cloneDeep({ history: nextHistory }));
      return;
    }

    setLog((prev) => [...prev, { label: '', command: text, message: [] }]);
    if (!showConsoleResults) setShowConsoleResults(true);
    fetchDataForQueryRequest(text);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitCommand();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (history.length === 0) return;
      const nextIdx = Math.min(historyIndex + 1, history.length - 1);
      setHistoryIndex(nextIdx);
      setInput(history[nextIdx]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIndex <= 0) {
        setHistoryIndex(-1);
        setInput('');
        return;
      }
      const nextIdx = historyIndex - 1;
      setHistoryIndex(nextIdx);
      setInput(history[nextIdx]);
    }
  };

  const rawNodeVersion =
    nodeVersion?.trim() ||
    (walletMap?.nodeVersion ? `${walletMap.nodeVersion}`.trim() : '');
  const nv = rawNodeVersion.replace(/^v(?=\d)/i, '');

  return (
    <div
      className={`react-console-container ${
        focused ? 'react-console-focus' : 'react-console-nofocus'
      }`}
      onClick={() => inputRef.current?.focus()}
    >
      <div className='react-console-welcome'>
        {`${CONSOLE_PROMPT_LABEL}${nv}`}
      </div>
      {log.map((entry, idx) => (
        <div key={idx} className='react-console-prompt-box'>
          <div>
            <span className='react-console-prompt-label'>{entry.label}</span>
            <span className='react-console-prompt'>{entry.command}</span>
          </div>
          {entry.message.map((msg, mIdx) => (
            <div key={mIdx} className='react-console-message'>
              {msg}
            </div>
          ))}
        </div>
      ))}
      <div className='react-console-prompt-box d-flex align-items-center'>
        <span className='react-console-prompt-label' />
        <input
          ref={inputRef}
          type='text'
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoFocus
          spellCheck={false}
          aria-label='RPC console input'
          className='react-console-prompt flex-grow-1 border-0 bg-transparent p-0'
          style={{ outline: 'none', color: 'inherit', fontFamily: 'inherit' }}
        />
      </div>
      <div ref={bottomRef} />
    </div>
  );
};

const mapStateToProps = (state) => {
  const {
    cli: { isLoading, result, isError, cliLog },
    wallet: { walletMap },
  } = state;
  return {
    isLoading,
    result,
    isError,
    cliLog,
    walletMap,
  };
};
const mapDispatchToProps = {
  fetchDataForQueryRequest: (query: string) =>
    fetchDataForQueryRequest({ query }),
  resetDataForQuery,
  storeCliLog: (logState: any) => storeCliLog(logState),
};

export default connect(mapStateToProps, mapDispatchToProps)(EchoConsole);
