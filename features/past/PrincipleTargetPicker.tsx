import { useEffect, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import type { Principle } from '../../types';
import type { Progress, Direction } from '../../types/futureDirection';
import { PastActionDialog } from '../../components/PastActionDialog';
import { lastActivity, progressView } from '../../services/futureProgress';
import {
  readFutureSnapshot,
  setDirectionPrinciple,
  setProgressPrinciple,
} from '../../services/futureRepository';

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
  const [directions, setDirections] = useState<Direction[]>([]);
  const [kind, setKind] = useState<'progress' | 'direction'>('progress');
  const [detach, setDetach] = useState<Progress | Direction>();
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
        setDirections(
          snapshot.state.directions.filter(
            (d) => !d.sourcePrincipleId || d.sourcePrincipleId === principle.id,
          ),
        );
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
        if (alive) setError(zh ? '暂时无法读取未来。' : 'Unable to read Future.');
      });
    return () => {
      alive = false;
    };
  }, [principle.id, load, zh]);
  const choose = async (item: Progress | Direction, linked: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      const saved =
        'directionIds' in item
          ? await setProgressPrinciple(item, principle, !linked)
          : await setDirectionPrinciple(item, principle, !linked);
      const madePrivate =
        linked && item.aiVisibility === 'allowed' && saved.aiVisibility === 'private';
      onSaved(
        (zh
          ? linked
            ? '已取消关联 · '
            : kind === 'direction'
              ? '已关联定向 · '
              : '已关联推进 · '
          : linked
            ? 'Unlinked · '
            : 'Linked · ') +
          item.title +
          (madePrivate ? (zh ? '（仅自己可见）' : ' (now private)') : ''),
      );
    } catch {
      setDetach(undefined);
      setError(zh ? '关联未保存，请重新核对。' : 'Link not saved. Check the latest items.');
      setBusy(false);
    }
  };
  const rows = kind === 'progress' ? (items ?? []) : directions;
  const matches = rows.filter((p) =>
    p.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );
  if (detach)
    return (
      <PastActionDialog
        title={zh ? '解除关联？' : 'Unlink?'}
        busy={busy}
        onCancel={() => setDetach(undefined)}
      >
        <p>{detach.title}</p>
        {detach.aiVisibility === 'allowed' && (
          <p>{zh ? '解除后将改为仅自己可见。' : 'This item will become private.'}</p>
        )}
        <div className="past-action-dialog__actions">
          <button data-cancel disabled={busy} onClick={() => setDetach(undefined)}>
            {zh ? '取消' : 'Cancel'}
          </button>
          <button disabled={busy} onClick={() => void choose(detach, true)}>
            {zh ? '确认解除' : 'Unlink'}
          </button>
        </div>
      </PastActionDialog>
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
          <div className="principle-target-tabs">
            {(['progress', 'direction'] as const).map((k) => (
              <button
                key={k}
                aria-pressed={kind === k}
                disabled={busy}
                onClick={() => {
                  setKind(k);
                  setQuery('');
                }}
              >
                {k === 'progress' ? (zh ? '推进' : 'Progress') : zh ? '定向' : 'Direction'}
              </button>
            ))}
          </div>
          {rows.length > 0 && (
            <div className="principle-choices">
              <h3>
                {kind === 'direction'
                  ? zh
                    ? '关联已有定向'
                    : 'Link existing direction'
                  : zh
                    ? '关联已有推进'
                    : 'Link existing progress'}
              </h3>
              {rows.length > 7 && (
                <input
                  type="search"
                  aria-label={
                    kind === 'direction'
                      ? zh
                        ? '搜索定向'
                        : 'Search directions'
                      : zh
                        ? '搜索推进'
                        : 'Search progress'
                  }
                  placeholder={
                    kind === 'direction'
                      ? zh
                        ? '搜索定向'
                        : 'Search directions'
                      : zh
                        ? '搜索推进'
                        : 'Search progress'
                  }
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              )}
              <div className="principle-reading-actions__options">
                {matches?.map((item) => {
                  const linked =
                    'directionIds' in item
                      ? !!item.principleIds?.includes(principle.id)
                      : item.sourcePrincipleId === principle.id;
                  const label = zh
                    ? linked
                      ? '取消关联'
                      : kind === 'direction'
                        ? '关联定向'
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
                      onClick={() => (linked ? setDetach(item) : void choose(item, false))}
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
                {!matches?.length && <p>{zh ? '没有匹配结果' : 'No matches'}</p>}
              </div>
            </div>
          )}
          <div className="principle-new-targets">
            <button type="button" onClick={() => onNew(kind)} disabled={busy}>
              <Plus size={16} aria-hidden />
              {kind === 'progress'
                ? zh
                  ? '新建推进'
                  : 'New progress'
                : zh
                  ? '新建定向'
                  : 'New direction'}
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
