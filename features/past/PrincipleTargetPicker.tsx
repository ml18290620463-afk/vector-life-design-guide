import { useEffect, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import type { Principle } from '../../types';
import type { Progress } from '../../types/futureDirection';
import { PastActionDialog } from '../../components/PastActionDialog';
import { lastActivity, progressView } from '../../services/futureProgress';
import { readFutureSnapshot, setProgressPrinciple } from '../../services/futureRepository';

export function PrincipleTargetPicker({
  zh,
  principle,
  onNew,
  onClose,
  onSaved,
}: {
  zh: boolean;
  principle: Principle;
  onNew: (target: 'progress' | 'direction') => void;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [items, setItems] = useState<Progress[]>();
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [load, setLoad] = useState(0);
  useEffect(() => {
    let alive = true;
    void readFutureSnapshot()
      .then((snapshot) => {
        if (!alive) return;
        if (snapshot.protectedVault) throw new Error('locked');
        const rows = progressView(snapshot.state).items.filter(
          (p) => p.endedAt === undefined || p.principleIds?.includes(principle.id),
        );
        setItems(
          rows.sort(
            (a, b) =>
              Number(!!b.principleIds?.includes(principle.id)) -
                Number(!!a.principleIds?.includes(principle.id)) ||
              lastActivity(b) - lastActivity(a),
          ),
        );
      })
      .catch(() => {
        if (alive) setError(zh ? '暂时无法读取推进。' : 'Unable to read progress.');
      });
    return () => {
      alive = false;
    };
  }, [principle.id, load, zh]);
  const choose = async (item: Progress, linked: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      const saved = await setProgressPrinciple(item, principle, !linked);
      const madePrivate =
        linked && item.aiVisibility === 'allowed' && saved.aiVisibility === 'private';
      onSaved(
        (zh ? (linked ? '已取消关联 · ' : '已关联推进 · ') : linked ? 'Unlinked · ' : 'Linked · ') +
          item.title +
          (madePrivate ? (zh ? '（仅自己可见）' : ' (now private)') : ''),
      );
    } catch {
      setError(zh ? '关联未保存，请重新核对。' : 'Link not saved. Check the latest items.');
      setBusy(false);
    }
  };
  const matches = items?.filter((p) =>
    p.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );
  return (
    <PastActionDialog
      title={zh ? '带到未来' : 'Bring to Future'}
      className="principle-reading-actions"
      busy={busy}
      onCancel={onClose}
    >
      <p>{principle.text}</p>
      {error ? (
        <div>
          <p role="alert">{error}</p>
          <button
            type="button"
            onClick={() => {
              setError('');
              setLoad((v) => v + 1);
            }}
          >
            {zh ? '重新读取' : 'Reload'}
          </button>
        </div>
      ) : !items ? (
        <p role="status">{zh ? '正在读取…' : 'Loading…'}</p>
      ) : (
        <>
          {items.length > 0 && (
            <div className="principle-choices">
              <h3>{zh ? '关联已有推进' : 'Link existing progress'}</h3>
              {items.length > 7 && (
                <input
                  type="search"
                  aria-label={zh ? '搜索推进' : 'Search progress'}
                  placeholder={zh ? '搜索推进' : 'Search progress'}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              )}
              <div className="principle-reading-actions__options">
                {matches?.map((item) => {
                  const linked = !!item.principleIds?.includes(principle.id);
                  const label = zh
                    ? linked
                      ? '取消关联'
                      : '关联推进'
                    : linked
                      ? 'Unlink'
                      : 'Link';
                  return (
                    <button
                      type="button"
                      key={item.id}
                      disabled={busy}
                      aria-label={label + ' · ' + item.title}
                      aria-pressed={linked}
                      onClick={() => void choose(item, linked)}
                    >
                      <span>{item.title}</span>
                      {linked && (
                        <small>
                          <Check size={14} aria-hidden />
                          {zh ? '已关联' : 'Linked'}
                        </small>
                      )}
                    </button>
                  );
                })}
                {!matches?.length && <p>{zh ? '没有匹配的推进' : 'No matches'}</p>}
              </div>
            </div>
          )}
          <div className="principle-new-targets">
            <button type="button" onClick={() => onNew('progress')} disabled={busy}>
              <Plus size={16} aria-hidden />
              {zh ? '新建推进' : 'New progress'}
            </button>
            <button type="button" onClick={() => onNew('direction')} disabled={busy}>
              <Plus size={16} aria-hidden />
              {zh ? '新建定向' : 'New direction'}
            </button>
          </div>
        </>
      )}
      <div className="past-action-dialog__actions">
        <button type="button" data-cancel disabled={busy} onClick={onClose}>
          {zh ? '取消' : 'Cancel'}
        </button>
      </div>
    </PastActionDialog>
  );
}
