import { useEffect, useRef } from 'react';
import { SilkButton } from '../../../components/silk/SilkButton';

export function AvatarModelFooter({
  decision,
  cancel,
  confirm,
  busy,
  error,
  status,
}: {
  decision: 'clear' | 'discard' | null;
  cancel: () => void;
  confirm: () => void;
  busy: boolean;
  error: string;
  status: string;
}) {
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (decision) keep.current?.focus();
  }, [decision]);
  return (
    <footer>
      {decision ? (
        <div className="avatar-model-decision">
          <p role="status">
            {decision === 'clear'
              ? '清除本机保存的模型配置？下次连接需要重新填写。'
              : '本次修改还未保存，确定离开？'}
          </p>
          <button ref={keep} type="button" onClick={cancel}>
            {decision === 'clear' ? '取消' : '继续填写'}
          </button>
          <button type="button" onClick={confirm}>
            {decision === 'clear' ? '确认清除' : '放弃修改'}
          </button>
        </div>
      ) : (
        <>
          {error && (
            <p role="alert" className="avatar-model-alert">
              {error}
            </p>
          )}
          {status && <p role="status">{status}</p>}
          <SilkButton type="submit" disabled={busy} className="avatar-model-primary">
            {busy ? '正在验证…' : '验证并保存'}
          </SilkButton>
        </>
      )}
    </footer>
  );
}
