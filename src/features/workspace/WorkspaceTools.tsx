import { useEffect, useRef, useState, type SubmitEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { ArrowUpRight, Terminal, X } from 'lucide-react';
import { navigation } from '../../config/site.mjs';
import { articleMatches } from '../research/search.mjs';
import { commandCompletions, runCommand } from '../terminal/commands.mjs';

interface Article {
  title: string;
  slug: string;
  description: string;
  category: string;
  tags: string[];
  href: string;
  legacyId?: number;
}
interface PaletteResult { label: string; href: string; keywords?: string; }
interface Line { text: string; href?: string; prompt?: boolean; }
interface Props { articles: Article[]; }

const initialOutput = [
  { text: 'Sleepy C2 · portfolio shell' },
  { text: 'Type "help" to get started.' },
];
const prompt = 'visitor@tiredperson:~$';

export default function WorkspaceTools({ articles }: Props) {
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [command, setCommand] = useState('');
  const [output, setOutput] = useState<Line[]>(initialOutput);
  const [history, setHistory] = useState<string[]>([]);
  const historyPosition = useRef<number | null>(null);
  const unsubmitted = useRef('');
  const commandInput = useRef<HTMLInputElement>(null);
  const terminalOutput = useRef<HTMLDivElement>(null);
  const terminalTrigger = useRef<HTMLElement | null>(null);
  const focusTerminalOnClose = useRef(false);
  const paletteTrigger = useRef<HTMLElement | null>(null);

  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const palette = useRef<HTMLDialogElement>(null);
  const paletteInput = useRef<HTMLInputElement>(null);
  const pages: PaletteResult[] = [
    ...navigation, { label: 'Open terminal', href: '#terminal', keywords: 'console shell' },
  ];
  const words = query.toLowerCase().trim().split(/\s+/u);
  const results: PaletteResult[] = [
    ...pages.filter((item) => words.every((word) =>
      `${item.label} ${item.href} ${item.keywords ?? ''}`.toLowerCase().includes(word))),
    ...articles.filter((article) => articleMatches(article, query)).map(({ title, href }) => ({ label: title, href })),
  ];
  const selection = Math.min(active, Math.max(0, results.length - 1));

  const openPalette = () => {
    const dialog = palette.current;
    if (!dialog || dialog.open) return;
    paletteTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setQuery('');
    setActive(0);
    dialog.showModal();
    paletteInput.current?.focus();
  };

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const trigger = event.target.closest<HTMLElement>('[data-open-tool]');
      if (trigger?.dataset.openTool === 'palette') openPalette();
      if (trigger?.dataset.openTool === 'terminal') {
        terminalTrigger.current = trigger;
        setTerminalOpen((open) => !open);
      }
    };
    const onKeydown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        openPalette();
      }
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKeydown);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKeydown);
    };
  }, []);

  useEffect(() => {
    document.body.classList.toggle('terminal-open', terminalOpen);
    document.querySelectorAll('[data-open-tool="terminal"]').forEach((trigger) => {
      trigger.setAttribute('aria-expanded', String(terminalOpen));
    });
    if (terminalOpen) commandInput.current?.focus();
    else terminalTrigger.current?.focus();
    return () => document.body.classList.remove('terminal-open');
  }, [terminalOpen]);

  useEffect(() => {
    const panel = terminalOutput.current;
    if (panel) panel.scrollTop = panel.scrollHeight;
  }, [output, terminalOpen]);

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const input = command.trim();
    if (!input) return;
    const result = runCommand(input, articles);
    setHistory((previous) => [...previous, input]);
    historyPosition.current = null;
    setCommand('');
    setOutput((previous) => result.clear ? []
      : [...previous, { text: `${prompt} ${input}`, prompt: true }, ...result.lines]);
    if (result.navigateTo) location.assign(result.navigateTo);
  };

  const terminalKeys = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') setTerminalOpen(false);
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      if (!history.length) return;
      event.preventDefault();
      const current = historyPosition.current ?? history.length;
      if (historyPosition.current === null) unsubmitted.current = command;
      const next = Math.min(history.length, Math.max(0, current + (event.key === 'ArrowUp' ? -1 : 1)));
      historyPosition.current = next;
      setCommand(history[next] ?? unsubmitted.current);
    }
    if (event.key === 'Tab' && !event.shiftKey && command) {
      const matches = commandCompletions(command, articles);
      if (!matches.length || (matches.length === 1 && matches[0] === command)) return;
      event.preventDefault();
      if (matches.length === 1) setCommand(matches[0]);
      else {
        const prefix = [...matches[0]].findIndex((char, index) => matches.some((match) => match[index] !== char));
        if (prefix > command.length) setCommand(matches[0].slice(0, prefix));
        else setOutput((previous) => [...previous, { text: matches.join('  ·  ') }]);
      }
    }
  };

  const choose = (href: string) => {
    if (href === '#terminal') {
      terminalTrigger.current = paletteTrigger.current;
      focusTerminalOnClose.current = true;
      palette.current?.close();
      setTerminalOpen(true);
    } else {
      location.assign(href);
    }
  };

  const paletteKeys = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (!results.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const index = (selection + results.length + (event.key === 'ArrowDown' ? 1 : -1)) % results.length;
      setActive(index);
      document.getElementById(`palette-option-${index}`)?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      choose(results[selection].href);
    }
  };

  return <>
    <section className="terminal" id="site-terminal" aria-label="Portfolio terminal" hidden={!terminalOpen}>
      <div className="row between terminal-bar">
        <span className="row accent"><Terminal size={15} aria-hidden="true" /> Terminal <span className="muted">/ Sleepy C2</span></span>
        <button type="button" className="icon-button" onClick={() => setTerminalOpen(false)} aria-label="Close terminal"><X size={16} /></button>
      </div>
      <div className="terminal-output" ref={terminalOutput} role="log" tabIndex={0} aria-label="Terminal output">
        {output.map(({ text, href, prompt: isPrompt }, index) =>
          <p className={isPrompt ? 'accent' : undefined} key={index}>{href ? <a href={href}>{text}</a> : text}</p>)}
      </div>
      <form onSubmit={submit}>
        <span className="accent" aria-hidden="true">{prompt}</span>
        <input ref={commandInput} aria-label="Terminal command" autoComplete="off" spellCheck={false}
          value={command} onChange={(event) => setCommand(event.target.value)} onKeyDown={terminalKeys} />
      </form>
    </section>
    <dialog className="palette" ref={palette} aria-labelledby="palette-title"
      onClose={() => {
        if (focusTerminalOnClose.current) commandInput.current?.focus();
        else paletteTrigger.current?.focus();
        focusTerminalOnClose.current = false;
      }}
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <div className="row between">
        <h3 id="palette-title">Quick search</h3>
        <button type="button" className="icon-button" onClick={() => palette.current?.close()} aria-label="Close quick search"><X size={17} /></button>
      </div>
      <input ref={paletteInput} type="search" role="combobox" aria-label="Search pages and blogs"
        aria-expanded={Boolean(results.length)} aria-autocomplete="list" aria-controls="palette-results"
        aria-activedescendant={results.length ? `palette-option-${selection}` : undefined}
        placeholder="Search pages and blogs…" value={query}
        onChange={(event) => { setQuery(event.target.value); setActive(0); }} onKeyDown={paletteKeys} />
      <div className="palette-results" id="palette-results" role="listbox" aria-label="Search results">
        {results.map(({ label, href }, index) =>
          <button type="button" id={`palette-option-${index}`} className="palette-result" role="option"
            key={href} aria-selected={index === selection} tabIndex={-1} onClick={() => choose(href)}>
            {label}<ArrowUpRight size={15} aria-hidden="true" />
          </button>)}
      </div>
      {!results.length && <p role="status" className="muted">No results found.</p>}
    </dialog>
  </>;
}
