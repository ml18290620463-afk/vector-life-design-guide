import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from 'react';
import { ChevronDown, ChevronLeft, MoreHorizontal, X } from 'lucide-react';
import { futureCopy } from './futureCopy';
import { useSystemClose } from '../../hooks/useSystemClose';
import { SilkModal, type SilkModalProps } from '../../components/silk/SilkModal';

type Close = () => void;

export function FutureDetailNav({
  previous,
  language,
  busy,
  onBack,
  manageLabel,
  onManage,
  children,
}: {
  previous: 'history' | 'direction' | 'action' | 'progress';
  language: 'zh' | 'en';
  busy: boolean;
  onBack: Close;
  manageLabel?: string;
  onManage: (open: boolean) => void;
  children?: ReactNode;
}) {
  const c = futureCopy[language];
  return (
    <>
      <button className="future-back" disabled={busy} onClick={onBack} aria-label={c.close}>
        <ChevronLeft size={21} aria-hidden="true" />
        {previous === 'history' ? c.historyTitle : previous === 'direction' ? c.title : c.progress}
      </button>
      {manageLabel && (
        <FutureActions label={manageLabel} busy={busy} open={!!children} onToggle={onManage}>
          {children}
        </FutureActions>
      )}
    </>
  );
}

const CloseContext = createContext<RefObject<Close | null> | null>(null);
export const FutureCloseProvider = CloseContext.Provider;

// The browser owns module history. Handle only the top local layer without adding fake URLs.
export function useFutureBack(page: RefObject<HTMLElement | null>, active: boolean, back: Close) {
  const modal = useRef<Close | null>(null);
  const previous = useRef(back);
  useSystemClose(active, () => (modal.current ?? previous.current)());
  useLayoutEffect(() => {
    previous.current = back;
  }, [back]);
  useLayoutEffect(() => {
    if (!active) return;
    const element = page.current;
    const onKey = (event: KeyboardEvent) => {
      if (
        event.key !== 'Escape' ||
        event.isComposing ||
        event.keyCode === 229 ||
        event.defaultPrevented
      )
        return;
      event.preventDefault();
      (modal.current ?? previous.current)();
    };
    element?.addEventListener('keydown', onKey);
    return () => {
      element?.removeEventListener('keydown', onKey);
    };
  }, [active, page]);
  return modal;
}

function useFutureLayer(open: boolean, close: Close) {
  const modal = useContext(CloseContext);
  useLayoutEffect(() => {
    if (!open || !modal) return;
    modal.current = close;
    return () => {
      if (modal.current === close) modal.current = null;
    };
  }, [open, close, modal]);
}

export function FutureModal(props: SilkModalProps) {
  useFutureLayer(props.open, props.onClose);
  return <SilkModal {...props} dismissOnBackdrop />;
}

// A disclosure keeps its subject in view. Only the editor or confirmation that
// it opens is modal, and closing that dialog returns to the persistent trigger.
export function FutureActions({
  label,
  noteId,
  busy,
  open,
  onToggle,
  children,
}: {
  label: string;
  noteId?: string;
  busy: boolean;
  open: boolean;
  onToggle: (open: boolean) => void;
  children: ReactNode;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const focusTrigger = () => trigger.current?.focus({ preventScroll: true });
  const dismiss = () => {
    if (busy) return;
    focusTrigger();
    onToggle(false);
  };
  useFutureLayer(open, dismiss);
  useLayoutEffect(() => {
    if (!open || busy) return;
    const outside = (event: Event) => {
      if (
        event.target instanceof Element &&
        event.target.closest('dialog[open],.silk-modal-backdrop')
      )
        return;
      if (!root.current?.contains(event.target as Node)) onToggle(false);
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside, true);
    };
  }, [open, busy, onToggle]);
  const ToggleIcon = noteId ? (open ? X : MoreHorizontal) : ChevronDown;
  return (
    <div ref={root} className={noteId ? 'future-note-actions' : 'future-management'}>
      <button
        type="button"
        ref={trigger}
        data-focus={noteId ?? 'management'}
        disabled={busy}
        className={noteId ? 'future-icon' : 'future-manage'}
        aria-label={noteId ? label : undefined}
        aria-describedby={noteId ?? 'future-detail-title'}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => {
          focusTrigger();
          onToggle(!open);
        }}
      >
        {!noteId && label}
        <ToggleIcon aria-hidden="true" size={noteId ? 20 : 15} />
      </button>
      {open && (
        <div
          id={id}
          role="group"
          aria-label={label}
          aria-describedby={noteId ?? 'future-detail-title'}
          className={noteId ? 'future-note-tools' : 'future-options'}
          onClickCapture={(event) => {
            if ((event.target as Element).closest('button[aria-haspopup="dialog"]')) focusTrigger();
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

type ReturnPoint = {
  key: string;
  neighbor?: string;
  container?: Element | null;
  scroll?: number;
  rowTop?: number;
};

function focusTarget(page: HTMLElement | null, key: string) {
  return (
    page &&
    Array.from(page.querySelectorAll<HTMLElement>('[data-focus]')).find(
      (el) => el.dataset.focus === key,
    )
  );
}

export function futureScrollContainer(element: Element | null) {
  let container = element?.parentElement;
  while (container && !/(auto|scroll)/.test(getComputedStyle(container).overflowY))
    container = container.parentElement;
  return container ?? document.scrollingElement;
}

function viewportTop(container: Element) {
  return container === document.scrollingElement ? 0 : container.getBoundingClientRect().top;
}

export function useFutureFocus(page: RefObject<HTMLElement | null>, ready: boolean) {
  const stack = useRef<ReturnPoint[]>([]);
  const restore = useRef<ReturnPoint | null>(null);
  useLayoutEffect(() => {
    const point = restore.current;
    if (!page.current || !ready || !point) return;
    const target =
      focusTarget(page.current, point.key) ??
      (point.neighbor ? focusTarget(page.current, point.neighbor) : null);
    if (point.container && point.scroll !== undefined) {
      // A new update moves the action to the top. Anchor the row, not its old index.
      const container = futureScrollContainer(page.current) ?? point.container;
      if (target && point.rowTop !== undefined) {
        const rect = target.getBoundingClientRect();
        const offset = Math.max(0, Math.min(point.rowTop, container.clientHeight - rect.height));
        container.scrollTop += rect.top - viewportTop(container) - offset;
      } else container.scrollTop = point.scroll;
    }
    const next =
      target ?? page.current.querySelector<HTMLElement>('.future-back,[aria-selected="true"]');
    next?.focus({ preventScroll: !!point.container && !!target });
    restore.current = null;
  });
  return {
    enter(key: string, neighbor?: string) {
      const container = futureScrollContainer(page.current);
      const target = focusTarget(page.current, key);
      const rowTop =
        container && target
          ? target.getBoundingClientRect().top - viewportTop(container)
          : undefined;
      stack.current.push({ key, neighbor, container, scroll: container?.scrollTop, rowTop });
      if (container) container.scrollTop = 0;
      restore.current = { key: 'back' };
    },
    back() {
      restore.current = stack.current.pop() ?? { key: 'home' };
    },
    stay(key: string) {
      restore.current = { key, container: futureScrollContainer(page.current) };
    },
    reset(key: string) {
      stack.current = [];
      restore.current = { key };
    },
  };
}
