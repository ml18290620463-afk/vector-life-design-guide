import '@testing-library/jest-dom/vitest';
import { useState } from 'react';
import { clear, get, set } from 'idb-keyval';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AvatarMemoryLibrary } from './AvatarMemoryLibrary';
import { cognition, evidenceGraph } from '../../../tests/fixtures/avatarOntology';
import { AVATAR_ONTOLOGY_KEY } from '../../../services/avatarOntologyKey';
import { DiaryStorageKeys as K } from '../../../services/diaryStorage';
import {
  initializeAvatarOntology,
  readAvatarOntology,
  type AvatarOntologySnapshot,
} from '../../../services/avatarOntologyStore';
import { useAppStore } from '../../../stores/appStore';
import type { CognitiveObject } from '../types';
import type { DiaryEntry } from '../../../types';
import * as archive from '../../../services/avatarOntologyArchive';

const entries: DiaryEntry[] = [1, 2].map((day) => ({
  id: `e${day}`,
  title: '',
  content: '我喜欢安静，也会提前准备',
  tags: [],
  createdAt: Date.UTC(2026, 0, day),
  aiVisibility: 'allowed',
  isLocked: false,
}));
const pending = (id = 'p', statement = '我喜欢安静') =>
  cognition({
    id,
    lineageId: id,
    domain: 'about_me',
    category: 'preferences_boundaries',
    status: 'candidate',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    confirmedAt: undefined,
    statement,
    evidenceGate: {
      requiresMultiSourceGate: false,
      independentExperienceCount: 0,
      distinctUserMessageCount: 0,
      distinctDateCount: 0,
      distinctSessionCount: 0,
      isReadyForConfirmation: false,
    },
  });
const confirmed = (overrides: Partial<CognitiveObject> = {}) =>
  cognition({
    ...pending(overrides.id ?? 'p'),
    status: 'confirmed',
    confirmedAt: new Date(0).toISOString(),
    evidenceGate: {
      requiresMultiSourceGate: false,
      independentExperienceCount: 2,
      distinctUserMessageCount: 0,
      distinctDateCount: 2,
      distinctSessionCount: 0,
      isReadyForConfirmation: true,
    },
    ...overrides,
  });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const openPending = (count = 1) => click(`待确认 · ${count}`);
const search = (value: string) => {
  if (!screen.queryByRole('searchbox')) click('搜索记忆');
  fireEvent.change(screen.getByRole('searchbox'), { target: { value } });
};

beforeEach(async () => {
  await clear();
  localStorage.clear();
  useAppStore.setState({ masterPassword: null, isUnlocked: true });
  await initializeAvatarOntology();
});
afterEach(() => vi.restoreAllMocks());
async function setup(
  objects: CognitiveObject[],
  customize?: (graph: AvatarOntologySnapshot) => void,
) {
  const graph = evidenceGraph(objects, entries);
  for (const object of graph.objects)
    object.evidenceGate.requiresMultiSourceGate = object.domain === 'my_understanding';
  customize?.(graph);
  await set(K.entries, entries);
  await set(AVATAR_ONTOLOGY_KEY, graph);
  const toast = vi.fn();
  const revise = vi.fn().mockResolvedValue(undefined);
  const refresh = vi.fn();
  function Harness() {
    const [current, update] = useState(graph);
    const [history, setHistory] = useState(false);
    return (
      <>
        <button onClick={() => setHistory(!history)}>{history ? '理解' : '变化'}</button>
        <AvatarMemoryLibrary
          key={String(history)}
          historyView={history}
          graph={current}
          entries={entries}
          showToast={toast}
          onAdd={vi.fn()}
          onRevise={revise}
          onRefresh={() => {
            refresh();
            void readAvatarOntology().then(update);
          }}
        />
      </>
    );
  }
  render(<Harness />);
  return { graph, toast, revise, refresh };
}

it('excludes candidates from confirmed search and keeps failed reviews retryable', async () => {
  const { toast, refresh } = await setup([
    pending(),
    confirmed({ id: 'other', statement: '我喜欢散步' }),
  ]);
  search('安静');
  expect(screen.queryByText('我喜欢安静')).toBeNull();
  search('');
  click('关闭搜索');
  openPending();
  const failed = vi
    .spyOn(archive, 'reviewArchiveCognition')
    .mockRejectedValueOnce(new Error('write failed'));
  click('让分身记住');
  await waitFor(() => expect(toast).toHaveBeenCalledWith('保存失败，请重试'));
  expect(refresh).not.toHaveBeenCalled();
  expect(screen.getByRole('textbox', { name: '记忆内容' })).toHaveValue('我喜欢安静');
  failed.mockRestore();
  click('让分身记住');
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect((await readAvatarOntology()).objects[0]).toMatchObject({
    status: 'confirmed',
    privacy: { aiVisible: true },
  });
});
it('confirms cognition without mirroring it into Future or principles', async () => {
  await setup([pending()]);
  const future = await get(K.future);
  const principles = await get(K.principles);
  openPending();
  click('让分身记住');
  await waitFor(async () =>
    expect((await readAvatarOntology()).objects[0].status).toBe('confirmed'),
  );
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /偏好与边界/ })).toHaveTextContent('1 条'),
  );
  click(/偏好与边界/);
  expect(screen.getByRole('button', { name: /我喜欢安静/ })).toBeInTheDocument();
  expect(await get(K.future)).toEqual(future);
  expect(await get(K.principles)).toEqual(principles);
});
it('filters native about-me categories without duplicating or hiding pending items', async () => {
  await setup([
    confirmed(),
    confirmed({ id: 'role', category: 'foundation_situation', statement: '我是一名设计师' }),
    pending('waiting', '待确认的偏好'),
  ]);
  expect(screen.queryByText('最近确认')).toBeNull();
  expect(screen.queryByText('我是一名设计师')).toBeNull();
  const directory = within(screen.getByLabelText('关于我的内部维度'));
  expect(directory.queryByText('我喜欢安静')).toBeNull();
  expect(directory.queryByText('我是一名设计师')).toBeNull();
  click(/偏好与边界/);
  expect(screen.getByRole('button', { name: /我喜欢安静/ })).toBeInTheDocument();
  expect(screen.queryByText('我是一名设计师')).toBeNull();
  click('返回');
  click(/基础与处境/);
  expect(screen.getByRole('button', { name: /我是一名设计师/ })).toBeInTheDocument();
  click('返回');
  openPending();
  expect(within(screen.getByRole('dialog')).getByRole('textbox')).toHaveValue('待确认的偏好');
});
it('searches across the whole library and keeps the query on category return', async () => {
  await setup([
    confirmed(),
    confirmed({
      id: 'pattern',
      domain: 'my_understanding',
      category: 'understanding_judgment',
      statement: '我会提前准备',
    }),
  ]);
  search('准备');
  expect(screen.getByRole('button', { name: /我会提前准备/ })).toBeInTheDocument();
  expect(screen.getByRole('searchbox')).toHaveValue('准备');
  expect(screen.getByRole('button', { name: /我会提前准备/ })).toBeInTheDocument();
  click('清除筛选');
  expect(screen.getByRole('searchbox')).toHaveValue('');
  click('关闭搜索');
  click(/理解与判断/);
  click('搜索记忆');
  search('准备');
  click('返回');
  expect(screen.getByRole('searchbox')).toHaveValue('准备');
  expect(screen.getByRole('button', { name: /我会提前准备/ })).toBeInTheDocument();
  click('关闭搜索');
  expect(screen.queryByRole('searchbox')).toBeNull();
});
it('filters confirmed cognition across domains by record tag', async () => {
  await setup(
    [
      confirmed({ id: 'self' }),
      confirmed({
        id: 'pattern',
        domain: 'my_understanding',
        category: 'understanding_judgment',
        statement: '我会提前准备',
      }),
    ],
    (graph) => {
      graph.edges.push({
        id: 'tag-self',
        schemaVersion: 2,
        type: 'SCOPED_IN',
        fromId: 'self',
        toId: 'tag:工作',
        tagLabel: '工作',
        bindingSource: 'inherited_from_evidence',
        evidenceWeight: 1,
        createdAt: new Date().toISOString(),
      });
      graph.edges.push({
        id: 'tag-pattern',
        schemaVersion: 2,
        type: 'SCOPED_IN',
        fromId: 'pattern',
        toId: 'tag:工作',
        tagLabel: '工作',
        bindingSource: 'inherited_from_evidence',
        evidenceWeight: 1,
        createdAt: new Date().toISOString(),
      });
    },
  );
  click('搜索记忆');
  click('#工作');
  expect(screen.getByRole('button', { name: /我喜欢安静/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /我会提前准备/ })).toBeInTheDocument();
});
it('does not offer reconfirmation or inflate evidence on confirmed cognition', async () => {
  const { graph } = await setup([confirmed()]);
  click(/偏好与边界/);
  click(/我喜欢安静/);
  expect(screen.queryByRole('button', { name: /准确|仍适用|确认记住/ })).toBeNull();
  click('关闭');
  expect(await readAvatarOntology()).toEqual(graph);
});
it('rejects cognition while preserving original records and evidence', async () => {
  const { graph } = await setup([confirmed()]);
  click(/偏好与边界/);
  click(/我喜欢安静/);
  click('暂不采用');
  click('暂不采用');
  await waitFor(async () =>
    expect((await readAvatarOntology()).objects[0].status).toBe('rejected'),
  );
  expect((await readAvatarOntology()).edges).toEqual(graph.edges);
  expect(await get(K.entries)).toEqual(entries);
});
it('routes confirmed edits through fresh extraction rather than direct mutation', async () => {
  const { graph, revise } = await setup([confirmed()]);
  click(/偏好与边界/);
  click(/我喜欢安静/);
  click('调整表述');
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '我偏好独处' } });
  click('保存修改');
  await waitFor(() => expect(revise).toHaveBeenCalledWith(graph.objects[0], '我偏好独处'));
  expect(await readAvatarOntology()).toEqual(graph);
});
it('routes candidate edits through re-verification and keeps failed edits available', async () => {
  const { graph, revise, toast } = await setup([pending()]);
  revise.mockRejectedValueOnce(new Error('verification failed'));
  openPending();
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '我偏好独处' } });
  click('让分身记住');
  await waitFor(() => expect(toast).toHaveBeenCalledWith('保存失败，请重试'));
  expect(screen.getByRole('textbox')).toHaveValue('我偏好独处');
  expect(await readAvatarOntology()).toEqual(graph);
});
it('shows confirmed revisions as revisions, never proof of growth or manual additions', async () => {
  await setup(
    [
      confirmed({
        id: 'before',
        lineageId: 'before',
        status: 'superseded',
        statement: '以前偏好独处',
      }),
      confirmed({ id: 'after', statement: '现在偏好协作', version: 2, lineageId: 'before' }),
    ],
    (graph) => {
      graph.edges.push({
        id: 'revision',
        schemaVersion: 2,
        type: 'SUPERSEDES',
        fromId: 'after',
        toId: 'before',
        confirmedByUserAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      });
    },
  );
  click('变化');
  const revisions = screen.getByRole('region', { name: '已确认的变化' });
  expect(within(revisions).getAllByRole('article')).toHaveLength(1);
  expect(revisions).not.toHaveTextContent('成长');
  expect(screen.getByText('此前看法')).toBeInTheDocument();
  expect(screen.getByText('以前偏好独处')).toBeInTheDocument();
  expect(screen.getByText('最新认识')).toBeInTheDocument();
  expect(screen.getByText('现在偏好协作')).toBeInTheDocument();
  search('协作');
  expect(screen.getAllByText('现在偏好协作')).toHaveLength(1);
  expect(screen.queryByLabelText('已确认记忆')).toBeNull();
  search('不存在');
  expect(screen.getByText('没有匹配的变化')).toBeInTheDocument();
  click('理解');
  expect(screen.queryByRole('searchbox')).toBeNull();
  expect(screen.queryByRole('button', { name: '去对话中添加记忆' })).toBeNull();
});
it('hides private retained memories, tags, counts and search without changing the underlying record', async () => {
  const { graph } = await setup(
    [
      confirmed({
        status: 'retained_after_source_delete',
        privacy: { sensitivity: 'normal', aiVisible: false, traceabilityDegraded: true },
      }),
    ],
    (g) => {
      g.edges = [];
    },
  );
  expect(screen.queryByText('我喜欢安静')).toBeNull();
  expect(screen.queryByRole('searchbox')).toBeNull();
  click(/偏好与边界/);
  expect(screen.getByText('暂无内容')).toBeInTheDocument();
  expect(await readAvatarOntology()).toEqual(graph);
});
it('supports rejection in the review dialog and no source deletion', async () => {
  await setup([pending()]);
  openPending();
  click('暂不采用');
  await waitFor(async () =>
    expect((await readAvatarOntology()).objects[0].status).toBe('rejected'),
  );
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(await get(K.entries)).toEqual(entries);
});
it('omits expired candidates from the pending list', async () => {
  await setup([{ ...pending(), createdAt: new Date(Date.now() - 86400000).toISOString() }]);
  expect(screen.queryByText(/待确认 ·/)).toBeNull();
});
it('requires one dialog per memory and never adopts the remaining queue', async () => {
  await setup(
    [pending('first'), pending('second', '我会提前准备')].map((o) => ({
      ...o,
      updatedAt: new Date().toISOString(),
    })),
  );
  openPending(2);
  expect(screen.queryByText(/一键确认/)).toBeNull();
  expect(within(screen.getByRole('dialog')).queryByRole('checkbox')).toBeNull();
  click('让分身记住');
  await waitFor(() => expect(screen.getByRole('textbox')).toHaveValue('我会提前准备'));
  click('关闭');
  expect((await readAvatarOntology()).objects.map((object) => object.status)).toEqual([
    'confirmed',
    'candidate',
  ]);
});
it('confirms only the selected memory and compares revisions in a separate dialog', async () => {
  const prior = confirmed({ id: 'prior', lineageId: 'prior', statement: '以前喜欢独自做决定' });
  const rev = cognition({
    ...pending('rev', '现在重要方案喜欢先讨论'),
    pendingRevision: { previousObjectId: 'prior', reason: '方式发生变化' },
  });
  await setup(
    [prior, pending('tagged-a', '工作时我喜欢安静'), pending('hidden-b', '周末喜欢散步'), rev],
    (graph) => {
      graph.edges.push({
        id: 'tag-a',
        schemaVersion: 2,
        type: 'SCOPED_IN',
        fromId: 'tagged-a',
        toId: 'tag:工作',
        tagLabel: '工作',
        bindingSource: 'inherited_from_evidence',
        evidenceWeight: 1,
        createdAt: new Date().toISOString(),
      });
      graph.edges.push({
        id: 'tag-rev',
        schemaVersion: 2,
        type: 'SCOPED_IN',
        fromId: 'rev',
        toId: 'tag:工作',
        tagLabel: '工作',
        bindingSource: 'inherited_from_evidence',
        evidenceWeight: 1,
        createdAt: new Date().toISOString(),
      });
    },
  );
  openPending(3);
  click('关闭');
  click('搜索记忆');
  click('#工作');
  click('工作时我喜欢安静');
  click('让分身记住');
  await waitFor(async () => {
    const objs = (await readAvatarOntology()).objects;
    expect(objs.find((o) => o.id === 'tagged-a')?.status).toBe('confirmed');
    expect(objs.find((o) => o.id === 'hidden-b')?.status).toBe('candidate');
    expect(objs.find((o) => o.id === 'rev')?.status).toBe('candidate');
    expect(objs.find((o) => o.id === 'prior')?.status).toBe('confirmed');
  });
  // Clicking 保留原说法 keeps prior intact and marks rev rejected.
  click('现在重要方案喜欢先讨论');
  expect(screen.getByText('以前喜欢独自做决定')).toBeInTheDocument();
  click('保留原说法');
  await waitFor(async () => {
    const objs = (await readAvatarOntology()).objects;
    expect(objs.find((o) => o.id === 'rev')?.status).toBe('rejected');
    expect(objs.find((o) => o.id === 'prior')?.status).toBe('confirmed');
  });
});
it('clears the active tag filter when clicking back from tag search results', async () => {
  await setup([confirmed({ id: 'self' })], (graph) => {
    graph.edges.push({
      id: 'tag-self',
      schemaVersion: 2,
      type: 'SCOPED_IN',
      fromId: 'self',
      toId: 'tag:工作',
      tagLabel: '工作',
      bindingSource: 'inherited_from_evidence',
      evidenceWeight: 1,
      createdAt: new Date().toISOString(),
    });
  });
  click('搜索记忆');
  click('#工作');
  expect(screen.getByText('搜索结果')).toBeInTheDocument();
  click('清除筛选');
  expect(screen.queryByText('搜索结果')).toBeNull();
  expect(screen.getByRole('searchbox')).toHaveValue('');
  expect(screen.getByRole('button', { name: '#工作' })).toHaveAttribute('aria-pressed', 'false');
});
it('shows top 6 tags with expand toggle, folds unready observations to bottom, and keeps confirmed statements out of the directory', async () => {
  const unreadyObs = cognition({
    id: 'obs-1',
    lineageId: 'obs-1',
    domain: 'my_understanding',
    category: 'understanding_judgment',
    status: 'candidate',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    confirmedAt: undefined,
    statement: '压力下我可能倾向先独处',
    evidenceGate: {
      requiresMultiSourceGate: true,
      independentExperienceCount: 1,
      distinctUserMessageCount: 0,
      distinctDateCount: 1,
      distinctSessionCount: 0,
      isReadyForConfirmation: false,
    },
  });
  await setup([confirmed({ id: 'self', statement: '写作时我需要安静' }), unreadyObs], (graph) => {
    for (let i = 1; i <= 8; i += 1) {
      graph.edges.push({
        id: `tag-${i}`,
        schemaVersion: 2,
        type: 'SCOPED_IN',
        fromId: 'self',
        toId: `tag:标签${i}`,
        tagLabel: `标签${i}`,
        bindingSource: 'inherited_from_evidence',
        evidenceWeight: 1,
        createdAt: new Date().toISOString(),
      });
    }
  });
  expect(screen.queryByText('写作时我需要安静')).toBeNull();
  // Unready observation is folded at the bottom and NOT counted in top pending button.
  expect(screen.queryByRole('button', { name: /待确认 ·/ })).toBeNull();
  expect(screen.getByText(/还在观察中/).closest('details')).not.toHaveAttribute('open');
  expect(screen.getByRole('heading', { name: '我的认识' })).toBeVisible();
  expect(screen.getByText('还在观察中（1 条线索）')).toBeInTheDocument();
  // Only top 6 tags shown initially, with expand button for remaining 2.
  click('搜索记忆');
  expect(screen.getByRole('button', { name: '更多标签 (+2)' })).toBeInTheDocument();
  click('更多标签 (+2)');
  expect(screen.getByRole('button', { name: '#标签8' })).toBeInTheDocument();
});

it.each(['基础与处境', '理解与判断'])(
  'shows only the category title for %s and restores focus on return',
  async (name) => {
    await setup([]);
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.getByRole('heading', { name: '我的认识' })).toBeVisible();
    const category = screen.getByRole('button', { name });
    fireEvent.click(category);
    expect(screen.getByRole('button', { name: '返回' })).toHaveTextContent(/^$/);
    expect(screen.getByRole('heading', { name })).toBeVisible();
    expect(screen.getByText('暂无内容')).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.queryByRole('button', { name: '搜索记忆' })).toBeNull();
    click('返回');
    expect(screen.getByRole('button', { name })).toHaveFocus();
  },
);
it('excludes private records from mixed results and category counts', async () => {
  await setup([
    confirmed(),
    confirmed({
      id: 'private',
      statement: '私人记录',
      privacy: { sensitivity: 'normal', aiVisible: false, traceabilityDegraded: false },
    }),
  ]);
  expect(screen.getByRole('button', { name: /偏好与边界/ })).toHaveTextContent('1 条');
  search('私人记录');
  expect(screen.getByText('没有匹配的记忆')).toBeInTheDocument();
});

it('removes a memory when a source becomes private, including an already open detail', async () => {
  const graph = evidenceGraph([confirmed()], entries);
  const props = { graph, entries, onRevise: vi.fn(), onRefresh: vi.fn(), showToast: vi.fn() };
  const view = render(<AvatarMemoryLibrary {...props} />);
  click(/偏好与边界/);
  click(/我喜欢安静/);
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  view.rerender(
    <AvatarMemoryLibrary
      {...props}
      entries={entries.map((e) => ({ ...e, aiVisibility: 'private' }))}
    />,
  );
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.queryByText(/我喜欢安静/)).toBeNull();
});
