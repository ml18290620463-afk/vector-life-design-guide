import './PrincipleWorkspace.css';
import type { DiaryEntry, Language, Principle } from '../../types';
import { PrincipleSourcePreview } from './PrincipleSourcePicker';

export function PrincipleBody({
  principle,
  entries,
  language,
}: {
  principle: Principle;
  entries: DiaryEntry[];
  language: Language;
}) {
  const zh = language === 'zh';
  const a = principle.application;
  const notes = [
    [zh ? '适用时刻' : 'When', a?.trigger],
    [zh ? '具体做法' : 'Action', a?.action],
    [zh ? '例外情况' : 'Exceptions', a?.exception],
  ].filter(([, v]) => v?.trim());
  return (
    <div className="principle-body">
      <p>{principle.text}</p>
      {notes.length > 0 && (
        <dl>
          {notes.map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {entries
        .filter(
          (e) =>
            principle.derivedFromEntryIds?.includes(e.id) &&
            !e.isEncrypted &&
            !e.isLocked &&
            !(e.unlockAt && e.unlockAt > Date.now()),
        )
        .map((e) => (
          <PrincipleSourcePreview key={e.id} entry={e} language={language} />
        ))}
    </div>
  );
}
