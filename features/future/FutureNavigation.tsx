import { createContext, useContext, useLayoutEffect, useRef, type RefObject } from 'react';
import { ChevronDown, ChevronLeft } from 'lucide-react';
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
}: {
  previous: 'history' | 'direction' | 'action' | 'progress';
  language: 'zh' | 'en';
  busy: boolean;
  onBack: Close;
  manageLabel?: string;
  onManage: () => void;
}) {
  const c = futureCopy[language];
  return (
    <>
      <button className="future-back" disabled={busy} onClick={onBack} aria-label={c.close}>
        <ChevronLeft size={21} aria-hidden="true" />
        {previous === 'history' ? c.historyTitle : previous === 'direction' ? c.title : c.progress}
      </button>
      {manageLabel && (
        <button
          disabled={busy}
          className="future-manage"
          title={manageLabel}
          aria-haspopup="dialog"
          onClick={onManage}
        >
          {c.more}
          <ChevronDown aria-hidden="true" size={15} />
        </button>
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
        modal.current ||
        event.key !== 'Escape' ||
        event.isComposing ||
        event.keyCode === 229 ||
        event.defaultPrevented
      )
        return;
      event.preventDefault();
      previous.current();
    };
    element?.addEventListener('keydown', onKey);
    return () => {
      element?.removeEventListener('keydown', onKey);
    };
  }, [active, page]);
  return modal;
}

export function FutureModal(props: SilkModalProps) {
  const modal = useContext(CloseContext);
  useLayoutEffect(() => {
    if (!props.open || !modal) return;
    modal.current = props.onClose;
    return () => {
      modal.current = null;
    };
  }, [props.open, props.onClose, modal]);
  return <SilkModal {...props} dismissOnBackdrop />;
}

type ReturnPoint = { key: string; container?: Element | null; scroll?: number };

export function futureScrollContainer(element: Element | null) {
  let container = element?.parentElement;
  while (container && !/(auto|scroll)/.test(getComputedStyle(container).overflowY))
    container = container.parentElement;
  return container ?? document.scrollingElement;
}

export function useFutureFocus(page: RefObject<HTMLElement | null>, ready: boolean) {
  const stack = useRef<ReturnPoint[]>([]);
  const restore = useRef<ReturnPoint | null>(null);
  useLayoutEffect(() => {
    const point = restore.current;
    if (!page.current || !ready || !point) return;
    const target = Array.from(page.current.querySelectorAll<HTMLElement>('[data-focus]')).find(
      (el) => el.dataset.focus === point.key,
    );
    if (point.container && point.scroll !== undefined) point.container.scrollTop = point.scroll;
    const next =
      target ?? page.current.querySelector<HTMLElement>('.future-back,[aria-selected="true"]');
    next?.focus({ preventScroll: !!point.container && !!target });
    restore.current = null;
  });
  return {
    enter(key: string) {
      const container = futureScrollContainer(page.current);
      stack.current.push({ key, container, scroll: container?.scrollTop });
      if (container) container.scrollTop = 0;
      restore.current = { key: 'back' };
    },
    back() {
      restore.current = stack.current.pop() ?? { key: 'home' };
    },
    reset(key: string) {
      stack.current = [];
      restore.current = { key };
    },
  };
}
