import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useActiveLibraryId, useLibraryFolders } from '../api/queries';
import { selectLibrary } from '../library/store';
import { Icon } from './Icon';

const VIEWPORT_MARGIN = 8;

interface LibraryOption {
  /** Undefined means all libraries. */
  id?: string;
  name: string;
}

/** Hidden unless the server offers a choice of libraries. */
export function LibrarySelect({ className = '' }: { className?: string }) {
  const { data: folders } = useLibraryFolders();
  const activeId = useActiveLibraryId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  // Hooks must run unconditionally; the folders may still be loading.
  const options: LibraryOption[] = folders && folders.length >= 2 ? [
    { name: 'All libraries' },
    ...folders.map((folder) => ({ id: folder.id, name: folder.name })),
  ] : [];
  const activeName = options.find((option) => option.id === activeId)?.name ?? 'All libraries';

  // The menu is portaled so the sticky header and sidebar cannot clip it, then clamped to the viewport.
  useLayoutEffect(() => {
    const button = buttonRef.current;
    const menu = menuRef.current;
    if (!open || !button || !menu) return;
    const anchor = button.getBoundingClientRect();
    const { width, height } = menu.getBoundingClientRect();
    const below = anchor.bottom + VIEWPORT_MARGIN;
    const top = below + height > window.innerHeight - VIEWPORT_MARGIN
      ? anchor.top - height - VIEWPORT_MARGIN
      : below;
    const clamp = (value: number, limit: number) => Math.max(VIEWPORT_MARGIN, Math.min(value, limit - VIEWPORT_MARGIN));
    menu.style.top = `${clamp(top, window.innerHeight - height)}px`;
    menu.style.left = `${clamp(anchor.left, window.innerWidth - width)}px`;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"], button')?.focus({ preventScroll: true });

    const close = () => setOpen(false);
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!buttonRef.current?.contains(target) && !menuRef.current?.contains(target)) close();
    };
    const onScroll = (event: Event) => {
      if (!menuRef.current?.contains(event.target as Node)) close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      close();
      buttonRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', close);
    window.addEventListener('hashchange', close);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('hashchange', close);
    };
  }, [open]);

  const onMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Tab') {
      event.preventDefault();
      setOpen(false);
      buttonRef.current?.focus({ preventScroll: true });
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button')];
    if (buttons.length === 0) return;
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === 'Home' ? 0
      : event.key === 'End' ? buttons.length - 1
        : event.key === 'ArrowDown' ? (current + 1) % buttons.length
          : (current <= 0 ? buttons.length : current) - 1;
    buttons[next].focus();
  };

  const choose = (id: string | undefined) => {
    selectLibrary(id);
    setOpen(false);
    buttonRef.current?.focus({ preventScroll: true });
  };

  if (options.length < 2) return null;

  return (
    <div className={`min-w-0 ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full min-w-0 items-center gap-2 rounded-lg border border-white/10 bg-panel/60 px-2.5 py-2 text-left transition hover:border-white/20 hover:bg-raised/70"
        aria-label={`Library: ${activeName}`}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Icon name="music" className="size-4 shrink-0 text-muted" />
        <span className="min-w-0 flex-1 truncate text-xs font-medium text-ink">{activeName}</span>
        <Icon name="chevronDown" className={`size-3.5 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && createPortal(
        <div
          ref={menuRef}
          className="fixed z-[60] max-h-[calc(100dvh-1rem)] w-56 overflow-y-auto rounded-xl border border-white/10 bg-panel/95 p-1.5 shadow-2xl shadow-black/60 backdrop-blur-xl"
          role="menu"
          aria-label="Library"
          onKeyDown={onMenuKeyDown}
        >
          {options.map((option) => {
            const selected = option.id === activeId;
            return (
              <button
                key={option.id ?? 'all'}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                onClick={() => choose(option.id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs transition hover:bg-raised ${selected ? 'text-accent' : 'text-ink hover:text-accent'}`}
              >
                <span className="min-w-0 flex-1 truncate">{option.name}</span>
                {selected && <Icon name="check" className="size-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>,
        document.body,
      )}
    </div>
  );
}