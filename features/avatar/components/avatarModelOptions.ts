import { modelError, type AvatarModelConfig } from '../api/avatarModel';
import { presets } from './avatarModelPresets';
export const modelOptionsFor = (
  presetIndex: number,
  liveModels: string[],
  selectedModel: string,
) => {
  const presetModels = presets[presetIndex]?.models || [];
  const options = liveModels.length
    ? presetModels.filter((item) => liveModels.includes(item.id))
    : [...presetModels];
  liveModels.forEach((id) => {
    if (!options.some((item) => item.id === id)) options.push({ id, label: id });
  });
  if (!liveModels.length && selectedModel && !options.some((item) => item.id === selectedModel)) {
    options.push({ id: selectedModel, label: `${selectedModel} · 当前填写` });
  }
  return options;
};
export const preferredModelFor = (available: string[], presetIndex: number, current: string) =>
  available.includes(current)
    ? current
    : presets[presetIndex]?.models.find((item) => available.includes(item.id))?.id ||
      available[0] ||
      current;

export type FieldKey = 'baseUrl' | 'apiKey' | 'model';
export type FieldErrors = Partial<Record<FieldKey, string>>;
export function modelFieldErrors(c: Pick<AvatarModelConfig, FieldKey>, listing: boolean) {
  const errors: FieldErrors = {};
  if (!c.baseUrl) {
    errors.baseUrl = '接口地址不能为空。';
  } else {
    try {
      const u = new URL(c.baseUrl);
      if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash)
        errors.baseUrl = '接口地址必须是干净的 HTTPS 地址，例如 https://api.openai.com/v1。';
    } catch {
      errors.baseUrl = '接口地址格式不正确，请填写 HTTPS 地址。';
    }
  }
  if (!c.apiKey) errors.apiKey = '请填写 API Key。';
  else if (/[\r\n]/.test(c.apiKey)) errors.apiKey = 'API Key 不能包含换行。';
  if (!listing && !c.model) errors.model = '请填写服务商提供的模型名称。';
  else if (!listing && /\s/.test(c.model)) {
    errors.model = c.baseUrl.includes('generativelanguage.googleapis.com')
      ? '暂未识别这个模型名称，请选择列表中的模型。'
      : '暂未识别这个名称，请识别模型后从列表选择，或粘贴服务商的模型名称。';
  }
  return errors;
}
export const modelErrorForCurrentConfig = (code: string, listing = false) => {
  if (listing) {
    return `${modelError(code)} 未能读取此 Key 的模型列表；你仍可从下方兼容模型中选择后验证。`;
  }
  return modelError(code);
};
