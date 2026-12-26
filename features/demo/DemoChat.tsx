import { SilkButton } from '../../components/silk/SilkButton';

export type DemoMessage = { role: 'user' | 'avatar'; text: string };

export function DemoChat({
  phone,
  messages,
  draft,
  setDraft,
  submitQuestion,
  t,
}: {
  phone: boolean;
  messages: DemoMessage[];
  draft: string;
  setDraft: (value: string) => void;
  submitQuestion: () => void;
  t: (zh: string, en: string) => string;
}) {
  return (
    <>
      <p className="demo-eyebrow">AVATAR</p>
      <h1>{t('让经历参与对话', 'Let experience join the conversation')}</h1>
      <p className="demo-muted">
        {phone
          ? t('本地模拟回复，不引用私密记录。', 'Local demo replies exclude private entries.')
          : t(
              '预置对话与新回答均为本地演示脚本，不连接模型服务；私密记录不会被引用。',
              'Seeded and new replies are local demo scripts, not live model output. Private entries are never referenced.',
            )}
      </p>
      <div className="demo-conversation">
        {messages.map((message, index) => (
          <div className={`demo-message demo-message--${message.role}`} key={index}>
            <small>
              {message.role === 'user'
                ? t('我', 'Me')
                : t('分身 · 演示回复', 'Avatar · demo response')}
            </small>
            <p>{message.text}</p>
          </div>
        ))}
      </div>
      <form
        className="demo-chat-form"
        onSubmit={(event) => {
          event.preventDefault();
          submitQuestion();
        }}
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          aria-label={t('向分身提问', 'Ask avatar')}
          placeholder={t('继续问一个问题…', 'Ask a follow-up…')}
        />
        <SilkButton type="submit">{t('发送', 'Send')}</SilkButton>
      </form>
    </>
  );
}
