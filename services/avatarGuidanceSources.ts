import type { AvatarOntologySnapshot } from './avatarOntologyStore';
import { aiPrivacyToken, canAIReadEntry } from './aiPrivacy';
import { resolveAvatarSourceEvidence } from './avatarSourceEvidence';
import { selectAvatarOntologyContext } from './avatarOntologyContext';
import type { ActionItem, DiaryEntry, Principle } from '../types';
import type { FutureState } from '../types/future';
import type { CognitiveObject } from '../features/avatar/types';
import { readAvatarNameStatement } from './avatarMemoryPolicy';
import { independentProgress } from './futureProgress';
import { stateFrom } from './futureDomain';
import { selectFutureAvatarContext } from './futureAvatarContext';
import type { GuidanceSource } from './avatarGuidance';
import { selectGuidanceResults } from './guidanceResults';
import {
  currentPrincipleIds,
  permittedPrincipleIds,
  currentPrinciples,
  historicalEvolutionPrinciples,
} from './principleRevision';

/** Read-only context. Suggestions never become user commitments implicitly. */
export function buildGuidanceSources(input: {
  entries: DiaryEntry[];
  principles: Principle[];
  actions: ActionItem[];
  future?: FutureState | import('../types/future').LegacyFutureState;
  now?: number;
  includeExpiredHistory?: boolean;
  diagnostics?: import('./avatarOntologyContext').OntologyRetrievalDiagnostics;
  graph: AvatarOntologySnapshot;
}): GuidanceSource[] {
  const normalizedFuture = stateFrom(input.future, input.actions);
  const migratedActionIds = new Set(
    normalizedFuture.legacyArchives?.flatMap((archive) => archive.actions.map((a) => a.id)),
  );
  const privacyToken = aiPrivacyToken(
    input.entries,
    normalizedFuture,
    input.actions,
    input.principles,
    input.graph,
  );
  // Legacy actions have their own consent, including before the first progress write.
  independentProgress(normalizedFuture);
  const now = input.now ?? Date.now();
  const accessible = input.entries.filter((entry) => canAIReadEntry(entry, now));
  if (input.diagnostics) input.diagnostics.privacyCount += input.entries.length - accessible.length;
  const entries = new Map(accessible.map((entry) => [entry.id, entry]));
  const denied = (ids: string[]) => ids.some((id) => !entries.has(id));
  const sessions = input.graph.sessions ?? [];
  const eligible = selectAvatarOntologyContext(
    input.graph,
    input.entries,
    privacyToken,
    now,
    input.includeExpiredHistory,
    input.diagnostics,
  );
  const sourceEntryIds = (id: string) =>
    eligible
      .find(({ object }) => object.id === id)
      ?.evidence.filter(
        (edge) => edge.sourceKind === 'now_entry' || edge.sourceKind === 'past_experience',
      )
      .map((edge) => edge.toId) ?? [];
  const activeUnderstanding = eligible
    .filter(({ object }) => object.domain === 'my_understanding')
    .map(({ object }) => object);
  const validOrigin = (id: string) =>
    Object.values(normalizedFuture?.archiveOrigins ?? {})
      .filter((origin) => origin.id === id)
      .every(
        (origin) =>
          origin.sourceRefs.length > 0 &&
          resolveAvatarSourceEvidence(origin.sourceRefs, input.entries, sessions, now, privacyToken)
            .length === origin.sourceRefs.length,
      );
  // Propagate revoked/missing provenance through the complete dependency graph.
  // A cycle is harmless unless one of its sources is denied.
  const dependencies = new Map<string, string[]>();
  const key = (kind: string, id: string) => `${kind}:${id}`;
  input.entries.forEach((e) => dependencies.set(key('entry', e.id), []));
  activeUnderstanding.forEach((p) =>
    dependencies.set(
      key('pattern', p.id),
      sourceEntryIds(p.id).map((id) => key('entry', id)),
    ),
  );
  const currentIds = currentPrincipleIds(input.principles);
  const permittedPrinciples = permittedPrincipleIds(input.principles, currentIds);
  input.principles.forEach((p) =>
    dependencies.set(key('principle', p.id), [
      ...(currentIds.has(p.id) && currentIds.get(p.id) !== p.id
        ? [key('principle', currentIds.get(p.id)!)]
        : []),
      ...(p.derivedFromEntryIds ?? []).map((id) => key('entry', id)),
      ...(p.sourcePatternIds ?? []).map((id) => key('pattern', id)),
      ...(p.derivedFromPracticeIds ?? []).map((id) => key('practice', id)),
    ]),
  );
  input.actions.forEach((a) =>
    dependencies.set(key('action', a.id), [
      ...(a.evidenceEntryIds ?? []).map((id) => key('entry', id)),
      ...[a.sourceEntryId, a.resultEntryId].flatMap((id) => (id ? [key('entry', id)] : [])),
      ...(a.principleId ? [key('principle', a.principleId)] : []),
      ...(a.goalId ? [key('future', a.goalId)] : []),
    ]),
  );
  normalizedFuture?.directions.forEach((d) =>
    dependencies.set(key('future', d.id), [
      ...(d.sourcePrincipleId ? [key('principle', d.sourcePrincipleId)] : []),
      ...(d.sourceEntryIds ?? []).map((id) => key('entry', id)),
      ...(input.actions.some((a) => a.id === d.id) ? [key('action', d.id)] : []),
    ]),
  );
  normalizedFuture?.directions.forEach((d) =>
    dependencies.set(key('practice', d.id), [key('future', d.id)]),
  );
  normalizedFuture?.events.forEach((e) =>
    dependencies.set(key('practice', e.id.replace(/^practice:/, '')), [
      key('future', e.directionId),
      ...(e.sourceEntryId ? [key('entry', e.sourceEntryId)] : []),
    ]),
  );
  for (const p of normalizedFuture.progress ?? []) {
    dependencies.set(
      key('future', p.id),
      (p.principleIds ?? []).map((id) => key('principle', id)),
    );
    for (const source of [p, ...p.notes])
      dependencies.set(key('practice', source.id), [key('future', p.id)]);
  }
  const blocked = new Set(
    input.entries.filter((e) => !canAIReadEntry(e, now)).map((e) => key('entry', e.id)),
  );
  input.principles
    .filter((p) => !permittedPrinciples.has(p.id))
    .forEach((p) => blocked.add(key('principle', p.id)));
  input.actions
    .filter(
      (a) =>
        a.aiVisibility !== 'allowed' ||
        (migratedActionIds.has(a.id) &&
          !normalizedFuture.directions.some((d) => d.id === a.id && d.aiVisibility === 'allowed')),
    )
    .forEach((a) => blocked.add(key('action', a.id)));
  [...normalizedFuture.directions, ...(normalizedFuture.progress ?? [])]
    .filter((v) => v.aiVisibility !== 'allowed')
    .forEach((v) => blocked.add(key('future', v.id)));
  for (const kind of ['action', 'future']) {
    for (const id of dependencies.keys())
      if (id.startsWith(`${kind}:`) && !validOrigin(id.slice(kind.length + 1))) blocked.add(id);
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const [id, refs] of dependencies) {
      if (!blocked.has(id) && refs.some((ref) => !dependencies.has(ref) || blocked.has(ref))) {
        blocked.add(id);
        changed = true;
      }
    }
  }
  const permitted = (kind: string, id: string) =>
    dependencies.has(key(kind, id)) && !blocked.has(key(kind, id));
  const future = normalizedFuture
    ? {
        ...normalizedFuture,
        progress: normalizedFuture.progress?.filter((p) => permitted('future', p.id)),
        directions: normalizedFuture.directions.filter((d) => permitted('future', d.id)),
      }
    : undefined;
  const excerpt = (text: string) =>
    text
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 700);
  const searchableExcerpt = (text: string) =>
    text
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 4000);
  const evidence = (ids: string[]) =>
    [...new Set(ids)]
      .flatMap((id) => {
        const entry = entries.get(id);
        return entry
          ? [
              {
                text: excerpt(`${entry.title}：${entry.content}`),
                searchText: searchableExcerpt(`${entry.title}：${entry.content}`),
                occurredAt: entry.createdAt,
                entryId: entry.id,
                source: 'entry' as const,
              },
            ]
          : [];
      })
      .sort((a, b) => b.occurredAt - a.occurredAt)
      .slice(0, 3);
  const patterns = activeUnderstanding.filter((p) => permitted('pattern', p.id));
  const principles = currentPrinciples(input.principles).filter(
    (p) =>
      permitted('principle', p.id) &&
      (p.sourcePatternIds ?? []).every((id) => patterns.some((pattern) => pattern.id === id)) &&
      !denied([
        ...(p.derivedFromEntryIds ?? []),
        ...activeUnderstanding
          .filter((pattern) => p.sourcePatternIds?.includes(pattern.id))
          .flatMap((pattern) => sourceEntryIds(pattern.id)),
      ]),
  );
  const actions = input.actions.filter(
    (a) =>
      permitted('action', a.id) &&
      (!a.principleId || principles.some((p) => p.id === a.principleId)) &&
      !denied([
        ...(a.evidenceEntryIds ?? []),
        ...(a.sourceEntryId ? [a.sourceEntryId] : []),
        ...(a.resultEntryId ? [a.resultEntryId] : []),
      ]),
  );
  const validEvents = (future?.events ?? []).filter(
    (e) =>
      permitted('future', e.directionId) &&
      !(e.sourceEntryId && denied([e.sourceEntryId])) &&
      !(e.sourceActionId && !actions.some((a) => a.id === e.sourceActionId)),
  );
  const eventResults = (events: typeof validEvents): NonNullable<GuidanceSource['results']> =>
    [...events]
      .filter(
        (e) =>
          // A progress update alone cannot establish an execution result.
          (e.completion || e.legacyEvidence) &&
          (e.kind === 'advance' || (e.kind === 'obstacle' && e.createdAt >= now - 30 * 86400000)),
      )
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((e) => ({
        text: excerpt(
          e.legacyEvidence?.nextStep
            ? `执行状态：${{ completed: '已完成', partial: '部分完成', not_completed: '未完成', cancelled: '已取消' }[e.legacyEvidence.status]}；实际记录：${e.content}；后续选择：${{ continue: '继续完成', adjust: '调整行动', pause: '暂停行动', end: '结束行动' }[e.legacyEvidence.nextStep]}`
            : e.content,
        ),
        occurredOn:
          e.legacyEvidence?.occurredOn ?? new Date(e.createdAt).toISOString().slice(0, 10),
        status: e.legacyEvidence?.status ?? (e.kind === 'advance' ? 'completed' : 'not_completed'),
      }))
      .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn))
      .filter(
        (r, i, all) =>
          all.findIndex(
            (x) => x.text === r.text && x.occurredOn === r.occurredOn && x.status === r.status,
          ) === i,
      )
      .slice(0, 3);
  const practiceResults = (ids: string[]) =>
    eventResults(validEvents.filter((e) => ids.includes(e.id.replace(/^practice:/, ''))));
  const actionResults = (id: string) =>
    eventResults(validEvents.filter((e) => e.sourceActionId === id));
  const kindOfCognition = (object: CognitiveObject): GuidanceSource['kind'] => {
    if (object.category === 'preferences_boundaries') return '偏好';
    if (object.category === 'values_motivation') return '驱动';
    return '背景';
  };
  const cognitionEvidence = (id: string): NonNullable<GuidanceSource['evidence']> =>
    [
      ...evidence(sourceEntryIds(id)),
      ...(eligible.find(({ object }) => object.id === id)?.evidence ?? [])
        .filter((edge) => edge.sourceKind === 'chat_user_message')
        .map((edge) => ({
          text: excerpt(edge.verbatimQuote),
          occurredAt: Date.parse(edge.sourceOccurredAt),
          source: 'message' as const,
        })),
    ].slice(0, 3);
  const sources: GuidanceSource[] = [
    ...patterns.map((p) => ({
      id: p.id,
      kind: '模式' as const,
      text: p.statement,
      module: 'past' as const,
      nature: 'inferred' as const,
      status: p.status,
      temporalStatus: 'current_understanding' as const,
      validFrom: Date.parse(p.validity.validFrom),
      validTo: p.validity.validUntil ? Date.parse(p.validity.validUntil) : undefined,
      detail: p.notes,
      evidence: cognitionEvidence(p.id),
    })),
    ...principles.map((p) => ({
      id: p.id,
      kind: '原则' as const,
      text: p.text,
      module: 'past' as const,
      relatedKeys: (p.sourcePatternIds ?? []).map((id) => `模式:${id}`),
      nature: 'explicit' as const,
      temporalStatus: 'current_understanding' as const,
      detail: p.application
        ? `适用情境：${p.application.trigger}；尝试方式：${p.application.action}${p.application.exception ? `；不适用情况：${p.application.exception}` : ''}`
        : undefined,
      evidence: evidence([
        ...(p.derivedFromEntryIds ?? []),
        ...patterns
          .filter((pattern) => p.sourcePatternIds?.includes(pattern.id))
          .flatMap((pattern) => sourceEntryIds(pattern.id)),
      ]),
      results: selectGuidanceResults(
        [
          ...accessible.flatMap((entry) =>
            (entry.principleFeedback ?? [])
              .filter(
                (f) =>
                  f.principleId === p.id &&
                  Number.isFinite(f.createdAt) &&
                  f.createdAt >= 0 &&
                  f.createdAt <= 8.64e15,
              )
              .map((f) => ({
                text: excerpt(`${entry.title}：${entry.content}`),
                occurredOn: new Date(f.createdAt).toISOString().slice(0, 10),
                status: f.outcome,
              })),
          ),
          ...actions.filter((a) => a.principleId === p.id).flatMap((a) => actionResults(a.id)),
          ...practiceResults(p.derivedFromPracticeIds ?? []),
        ]
          .filter(
            (result, index, all) =>
              all.findIndex(
                (other) =>
                  other.text === result.text &&
                  other.occurredOn === result.occurredOn &&
                  other.status === result.status,
              ) === index,
          )
          .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn))
          .map(({ text, occurredOn, status }) => ({ text, occurredOn, status })),
      ),
    })),
    ...historicalEvolutionPrinciples(input.principles)
      .filter(
        ({ principle, successor }) =>
          permitted('principle', successor.id) &&
          permitted('principle', principle.id) &&
          (principle.sourcePatternIds ?? []).every((id) =>
            patterns.some((pattern) => pattern.id === id),
          ) &&
          !denied([
            ...(principle.derivedFromEntryIds ?? []),
            ...activeUnderstanding
              .filter((pattern) => principle.sourcePatternIds?.includes(pattern.id))
              .flatMap((pattern) => sourceEntryIds(pattern.id)),
          ]),
      )
      .map(({ principle, successor }) => ({
        id: `${principle.id}:historical`,
        kind: '背景' as const,
        text: principle.text,
        module: 'past' as const,
        nature: 'explicit' as const,
        temporalStatus: 'historical_understanding' as const,
        validFrom: principle.createdAt,
        validTo: successor.revisedAt ?? successor.createdAt,
        detail: `过去的判断；在 ${new Date(successor.revisedAt ?? successor.createdAt).toLocaleDateString('zh-CN')} 后已发生变化，不作为当前原则`,
        evidence: evidence(principle.derivedFromEntryIds ?? []),
      })),
    ...actions
      .filter(
        (a) =>
          !migratedActionIds.has(a.id) && !normalizedFuture.directions.some((d) => d.id === a.id),
      )
      .filter(
        (a) =>
          (a.status === 'active' || a.status === 'pending' || actionResults(a.id).length > 0) &&
          (a.status === 'completed' ||
            a.status === 'abandoned' ||
            !a.goalId ||
            future?.directions.some((g) => g.id === a.goalId && g.status === 'active')),
      )
      .map((a) => ({
        id: a.id,
        sourceKey: `行动:${a.id}`,
        kind:
          a.status === 'completed' || a.status === 'abandoned'
            ? ('背景' as const)
            : ('行动' as const),
        text: a.title,
        module: 'now' as const,
        status: a.status,
        temporalStatus:
          a.status === 'completed' || a.status === 'abandoned'
            ? ('historical_fact' as const)
            : a.scheduledOn
              ? ('time_limited' as const)
              : ('current_understanding' as const),
        detail:
          [a.scheduledOn && `安排于 ${a.scheduledOn}`, a.question, a.rationale]
            .filter(Boolean)
            .map((v) => excerpt(v!))
            .join('；') || undefined,
        evidence: evidence([
          ...(a.evidenceEntryIds ?? []),
          ...(a.sourceEntryId ? [a.sourceEntryId] : []),
          ...(a.resultEntryId ? [a.resultEntryId] : []),
        ]),
        results: actionResults(a.id),
        relatedKeys: [
          a.goalId ? `目标:${a.goalId}` : '',
          a.principleId ? `原则:${a.principleId}` : '',
        ].filter(Boolean),
      })),
    ...(future
      ? selectFutureAvatarContext(
          { ...future, events: validEvents },
          {
            now,
            includeHistory: !!input.includeExpiredHistory,
            recentSince: now - 30 * 86400000,
          },
        )
      : []
    ).map((item) => ({
      id: item.id,
      sourceKey: `目标:${item.id}`,
      kind: item.temporalKind === 'time_limited' ? ('目标' as const) : ('背景' as const),
      text: `${item.directionTitle}：${item.content}`,
      module: 'future' as const,
      status: item.status,
      temporalStatus: item.temporalKind,
      results: eventResults(validEvents.filter((e) => e.directionId === item.id)),
      detail: [
        item.status === 'paused'
          ? '暂搁，不是已放弃'
          : item.status === 'abandoned'
            ? '已止损，不是暂搁'
            : '',
        item.temporalKind === 'time_limited' ? '当下计划，尚未完成' : '',
        item.stagnationDays ? `下一步已停滞 ${item.stagnationDays} 天` : '',
        item.blockerType,
      ]
        .filter(Boolean)
        .join('；'),
    })),
    ...eligible
      .filter(({ object }) => object.domain === 'about_me')
      .map(({ object }) => ({
        id: object.id,
        kind: kindOfCognition(object),
        text: object.statement,
        nature: 'explicit' as const,
        status: object.status,
        temporalStatus:
          object.validity.mode === 'staged'
            ? ('time_limited' as const)
            : ('current_understanding' as const),
        evidence: cognitionEvidence(object.id),
        validFrom: Date.parse(object.validity.validFrom),
        validTo: object.validity.validUntil ? Date.parse(object.validity.validUntil) : undefined,
        confirmedAt: object.confirmedAt ? Date.parse(object.confirmedAt) : undefined,
        avatarName: readAvatarNameStatement(object.statement) ?? undefined,
        module: sourceEntryIds(object.id).length ? ('past' as const) : ('now' as const),
        detail: object.notes,
      })),
    ...accessible.map((entry) => ({
      id: `entry:${entry.id}`,
      kind: '背景' as const,
      text: excerpt(`${entry.title}：${entry.content}`),
      nature: 'experience' as const,
      status: 'historical-record',
      temporalStatus: 'historical_fact' as const,
      module: 'past' as const,
      evidence: evidence([entry.id]),
    })),
  ];
  return sources
    .filter((source) => source.text.trim())
    .map((source) => ({
      ...source,
      domain: input.graph.objects.find((object) => object.id === source.id)?.domain,
      guardrail: input.graph.objects.find((object) => object.id === source.id)?.guardrail,
      ...(source.status === 'archived_expired'
        ? {
            temporalStatus: 'historical_understanding' as const,
            detail: `历史轨迹（阶段状态已到期）：${source.detail ?? source.text}`,
          }
        : {}),
      tags: [
        ...new Set([
          ...(source.id.startsWith('entry:') ? (entries.get(source.id.slice(6))?.tags ?? []) : []),
          ...input.graph.edges
            .filter((edge) => edge.type === 'SCOPED_IN' && edge.fromId === source.id)
            .map((edge) => (edge.type === 'SCOPED_IN' ? edge.tagLabel : '')),
        ]),
      ],
      aiPrivacyToken: privacyToken,
      text: source.text.slice(0, 4000),
      detail: source.detail?.slice(0, 2400),
    }));
}
