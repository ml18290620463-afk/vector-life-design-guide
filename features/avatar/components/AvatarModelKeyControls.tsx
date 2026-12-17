import { Eye, EyeOff } from 'lucide-react';

export function ApiKeyVisibility({
  visible,
  onToggle,
}: {
  visible: boolean;
  onToggle: () => void;
}) {
  return (
    <button type="button" aria-label="显示 API Key" aria-pressed={visible} onClick={onToggle}>
      {visible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
      <span>{visible ? '隐藏' : '显示'}</span>
    </button>
  );
}

export function RememberApiKey({
  checked,
  disabled,
  onChange,
}: {
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="avatar-model-storage">
      <label className="avatar-model-remember">
        <input
          id="avatar-remember-key"
          type="checkbox"
          aria-describedby="avatar-remember-key-hint"
          disabled={disabled}
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span>
          在此设备浏览器中记住 API Key
          <span className="avatar-model-remember__detail">，下次自动使用</span>
        </span>
      </label>
      <small className="avatar-model-hint" id="avatar-remember-key-hint">
        {checked
          ? '共用设备建议关闭。关闭后，Key 仅在本次会话有效。'
          : 'Key 仅在本次会话有效，服务商和模型选择会保留。'}
      </small>
    </div>
  );
}
