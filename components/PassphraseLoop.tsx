import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { MIN_PASSPHRASE_LENGTH, passphraseChecks, validPassphrase } from '../services/spaceKeys';
import type { SpaceText } from './SpaceCredentials';
import { PassphraseThreads } from './PassphraseThreads';
import './passphraseLoop.css';

function LengthHint({ children, t }: { children: ReactNode; t: SpaceText }) {
  const id = useId();
  const anchor = useRef<HTMLSpanElement>(null);
  const closeOnTap = useRef(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const outside = (event: Event) => {
      if (!anchor.current?.contains(event.target as Node)) close();
    };
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.target instanceof HTMLInputElement) close();
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', dismiss);
    window.addEventListener('blur', close);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', dismiss);
      window.removeEventListener('blur', close);
    };
  }, [open]);

  return (
    <span
      className="space-length"
      ref={anchor}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') setOpen(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') setOpen(false);
      }}
    >
      <button
        type="button"
        className="space-length-trigger"
        aria-describedby={id}
        onPointerDown={(event) => {
          // A tap can focus the button before click, opening the tip in between.
          closeOnTap.current = event.pointerType !== 'mouse' && open;
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={(event) => setOpen(event.detail === 0 || !closeOnTap.current)}
      >
        {children}
      </button>
      <span role="tooltip" id={id} className="space-length-tip" hidden={!open}>
        {t(
          `至少 ${MIN_PASSPHRASE_LENGTH} 个字符，首尾空格不计`,
          `At least ${MIN_PASSPHRASE_LENGTH} characters after trimming`,
        )}
      </span>
    </span>
  );
}

export function PassphraseLoop({
  pass,
  repeat,
  t,
}: {
  pass: string;
  repeat: string;
  t: SpaceText;
}) {
  const checks = passphraseChecks(pass);
  const matched = !!pass && pass === repeat;
  const ready = matched && validPassphrase(pass);
  // Character types describe the input. They do not restrict non-Latin passphrases.
  const lengthLabel = t(`至少 ${MIN_PASSPHRASE_LENGTH} 个字符`, `${MIN_PASSPHRASE_LENGTH}+ chars`);
  const steps: [string, boolean][] = [
    [lengthLabel, checks.length && checks.size],
    [t('大写字母', 'Uppercase'), /\p{Lu}/u.test(pass)],
    [t('小写字母', 'Lowercase'), /\p{Ll}/u.test(pass)],
    [t('数字', 'Number'), /\p{Nd}/u.test(pass)],
    [t('符号', 'Symbol'), /[\p{P}\p{S}]/u.test(pass)],
    [t('两次输入一致', 'Match'), matched],
  ];

  return (
    <div className="space-loop" data-ready={ready} data-testid="passphrase-loop">
      <div className="space-loop-graph">
        <PassphraseThreads />
        <ol aria-label={t('密令特征与确认', 'Passphrase features and confirmation')}>
          {steps.map(([label, met], i) => {
            const optional = i > 0 && i < steps.length - 1;
            const node = (
              <>
                <span className="space-dot" aria-hidden />
                {i === 0 && <span className="sr-only">{t('密令长度', 'Length')}</span>}
                <span className="space-loop-label">{label}</span>
                <span className="sr-only">
                  {optional ? t('，可选', ', optional') : t('，必需', ', required')}
                  {met ? t('，已检测到', ', detected') : t('，未检测到', ', not detected')}
                </span>
              </>
            );
            return (
              <li key={i} data-met={met} data-optional={optional}>
                {i === 0 ? <LengthHint t={t}>{node}</LengthHint> : node}
              </li>
            );
          })}
        </ol>
      </div>
      <span role="status" className="space-loop-status">
        {ready
          ? t('密令符合要求', 'Requirements met')
          : t('可用中文，字母、数字和符号均可选', 'Letters, digits and symbols are optional')}
      </span>
    </div>
  );
}
