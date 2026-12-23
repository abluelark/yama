import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import type { IconName } from './Icon';

export interface ActionMenuItem {
  label: string;
  /** Not needed for choices, which show a check mark instead. */
  icon?: IconName;
  description?: string;
  /** Set for items that are choices: whether this is the current one. */
  checked?: boolean;
  onSelect: () => void | Promise<void>;
  disabled?: boolean;
}

interface ActionMenuProps {
  label: string;
  items: ActionMenuItem[];
  /** The button's icon and tooltip; three dots by default. */
  icon?: IconName;
  title?: string;
}

const VIEWPORT_MARGIN = 8;

export function ActionMenu({ label, items, icon = 'more', title = 'More actions' }: ActionMenuProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();

  // The menu is portaled so scrolling rails cannot clip it, then clamped to the viewport.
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
    menu.style.left = `${clamp(anchor.right - width, window.innerWidth - width)}px`;
  }, [open, error]);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"], button:not(:disabled)')?.focus({ preventScroll: true });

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
      // Only this menu closes, not a view behind it that also listens for Escape.
      event.stopPropagation();
      close();
      buttonRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', close);
    window.addEventListener('hashchange', close);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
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
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    if (buttons.length === 0) return;
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === 'Home' ? 0
      : event.key === 'End' ? buttons.length - 1
        : event.key === 'ArrowDown' ? (current + 1) % buttons.length
          : (current <= 0 ? buttons.length : current) - 1;
    buttons[next].focus();
  };

  const select = async (item: ActionMenuItem) => {
    setBusy(item.label);
    setError(undefined);
    try {
      await item.onSelect();
      setOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The action could not be completed.');
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          setError(undefined);
          setOpen((value) => !value);
        }}
        className="grid size-10 shrink-0 place-items-center rounded-full text-muted transition hover:bg-raised/80 hover:text-ink"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        title={title}
      >
        <Icon name={icon} className="size-5" />
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          className="fixed z-[100] max-h-[calc(100dvh-1rem)] w-56 overflow-y-auto rounded-xl border border-white/10 bg-panel/95 p-1.5 shadow-2xl shadow-black/60 backdrop-blur-xl"
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKeyDown}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
              aria-checked={item.checked}
              disabled={item.disabled || busy !== undefined}
              onClick={() => void select(item)}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-xs text-ink transition hover:bg-raised hover:text-accent disabled:cursor-default disabled:opacity-40"
            >
              {busy === item.label
                ? <span className="size-4 animate-spin rounded-full border-2 border-muted/30 border-t-accent" />
                : item.icon
                  ? <Icon name={item.icon} className="size-4 shrink-0 text-muted" />
                  : <Icon name="check" className={`size-4 shrink-0 text-accent ${item.checked ? '' : 'invisible'}`} />}
              <span className="min-w-0">
                {item.label}
                {item.description && <span className="mt-1 block text-[0.68rem] leading-snug text-muted">{item.description}</span>}
              </span>
            </button>
          ))}
          {error && <p className="px-3 py-2 text-xs text-red-300" role="alert">{error}</p>}
        </div>,
        document.body,
      )}
    </>
  );
}
