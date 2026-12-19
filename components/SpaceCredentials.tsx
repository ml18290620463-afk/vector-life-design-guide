import { useEffect, useState, type FocusEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { MIN_PASSPHRASE_LENGTH, passphraseIssue } from '../services/spaceKeys';

export type SpaceText = (zh: string, en: string) => string;

export function passphraseHint(value: string, t: SpaceText) {
  switch (passphraseIssue(value)) {
    case 'short':
      return t(
        `至少 ${MIN_PASSPHRASE_LENGTH} 个字符`,
        `At least ${MIN_PASSPHRASE_LENGTH} characters`,
      );
    case 'repeated':
      return t('至少用 4 个不同的字符', 'Use 4 different characters');
    case 'reserved':
      return t('不能以 VECTOR- 开头', 'Avoid the VECTOR- prefix');
    case 'long':
      return t('口令过长，请缩短', 'Shorten your passphrase');
    default:
      return '';
  }
}

interface FieldProps {
  t: SpaceText;
  name: string;
  id?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  auto?: 'new-password' | 'current-password' | 'off';
  required?: boolean;
  revealable?: boolean;
  feedback?: 'new' | 'confirm';
  original?: string;
  verificationError?: string;
}

/** Each reveal is local to one field and ends on leaving the field or the page. */
export function SpaceField({
  t,
  name,
  id = name,
  label,
  value,
  onChange,
  auto = 'new-password',
  required = true,
  revealable = true,
  feedback,
  original,
  verificationError,
}: FieldProps) {
  const [visible, setVisible] = useState(false);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!visible) return;
    const hide = () => setVisible(false);
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', hide);
    window.addEventListener('blur', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('blur', hide);
    };
  }, [visible]);
  const confirm = feedback === 'confirm';
  const issue = feedback === 'new' ? passphraseHint(value, t) : '';
  const mismatch = confirm && !!value && !!original && value !== original;
  const hint =
    verificationError ||
    (mismatch && (touched || !original.startsWith(value))
      ? t('两次输入不一致', 'Does not match')
      : issue && value && (touched || passphraseIssue(value) !== 'short')
        ? issue
        : '');
  const invalid = !!hint;
  const fieldName = confirm
    ? t('确认内容', 'confirmation')
    : name === 'space-backup'
      ? t('备份凭据', 'backup credential')
      : name === 'space-rescue'
        ? t('密钥', 'key')
        : name === 'space-current'
          ? t('当前口令', 'current passphrase')
          : t('口令', 'passphrase');
  const conceal = (event: FocusEvent<HTMLInputElement | HTMLButtonElement>) => {
    if (!event.currentTarget.parentElement?.contains(event.relatedTarget)) {
      setVisible(false);
      setTouched(true);
    }
  };
  return (
    <div className="space-field">
      <div className="space-field-label">
        <label htmlFor={id}>{label}</label>
        {(feedback || verificationError) && (
          <span
            id={id + '-hint'}
            className={verificationError ? 'space-hint master-unlock-message' : 'space-hint'}
            role={invalid ? 'alert' : undefined}
            aria-live="polite"
            data-invalid={invalid || undefined}
          >
            {hint}
          </span>
        )}
      </div>
      <div className="space-input">
        <input
          id={id}
          name={name}
          data-testid={name}
          type={visible ? 'text' : 'password'}
          required={required}
          onBlur={conceal}
          value={value}
          aria-describedby={invalid ? id + '-hint' : undefined}
          aria-invalid={invalid || undefined}
          autoComplete={auto}
          onChange={(event) => onChange(event.target.value)}
          maxLength={512}
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="none"
        />
        {revealable && (
          <button
            type="button"
            className="space-visibility"
            aria-label={
              visible
                ? t('隐藏' + fieldName, 'Hide ' + fieldName)
                : t('显示' + fieldName, 'Show ' + fieldName)
            }
            aria-controls={id}
            onBlur={conceal}
            onMouseDown={(event) => {
              if (document.activeElement?.id === id) event.preventDefault();
            }}
            onClick={(event) => {
              if (!event.currentTarget.parentElement?.contains(document.activeElement)) {
                event.currentTarget.focus({ preventScroll: true });
              }
              setVisible((previous) => !previous);
            }}
          >
            {visible ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}
          </button>
        )}
      </div>
    </div>
  );
}

export function NewPassphraseFields({
  t,
  pass,
  repeat,
  setPass,
  setRepeat,
  change = false,
}: {
  t: SpaceText;
  pass: string;
  repeat: string;
  setPass: (value: string) => void;
  setRepeat: (value: string) => void;
  change?: boolean;
}) {
  return (
    <>
      <SpaceField
        t={t}
        name="space-pass"
        feedback="new"
        value={pass}
        onChange={setPass}
        label={change ? t('新口令', 'New passphrase') : t('设置接入密令', 'Set passphrase')}
      />
      <SpaceField
        t={t}
        name="space-repeat"
        feedback="confirm"
        revealable={change}
        original={pass}
        value={repeat}
        onChange={setRepeat}
        label={
          change
            ? t('确认新口令', 'Confirm new passphrase')
            : t('再次确认密令', 'Confirm passphrase')
        }
      />
    </>
  );
}
