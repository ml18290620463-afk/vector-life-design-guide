# VECTOR「未来」模块：当前实现全貌

> 快照日期：2026-11-28。依据 `分身修改版` 分支的**本地工作区**源码整理；Future 极简重构尚有未提交文件，因此本文不是 GitHub 已发布版本的说明。范围仅限「未来」。本文记录现状，供下一轮架构分析和重设计使用；不代表新的产品决策。

## 1. 模块定位与用户路径

「未来」当前把方向的设计和行动的反馈放在同一模块，界面用「进行中／酝酿中／已归档」三态组织，而底层仍保留愿景、目标、行动、进展事件及不同来源的反馈记录。用户从主工作区进入未来，创建方向，填写最小一步，在方向卡上记录推进或阻力，进入详情查看按时间倒序合并的进展流，最终显式完成或停止目标。

当前主视图并非独立的「设计／反馈」双页。若要恢复或重建这两个功能分区，需要明确它们与现有三态导航的关系，并保留旧数据的可读性。

### 当前可见流程

1. 页首显示「未来」、`+ 新方向`，以及 `SilkSegmentedTabs` 三态切换。
2. 新建方向的首屏显示「我想推进什么」和「最小的第一步」；附加衡量标准和背景在折叠区。旧量化目标可回显。
3. 进行中方向的卡片展示标题、当前最小一步和进展节点；超过三项时显示低干扰提示。
4. 行动卡的「推进了一步」立即保存实践记录，之后可补一行体感；「遇到阻力」展开轻标签和拆小步骤入口。
5. 方向详情展示当前步骤、统一进展流、编辑、完成目标、归档／停止。终态操作由 `GrowthLoopCompletionDialog` 显式确认，发现文字可选。
6. 被保护的 Vault 不显示可写编辑器；写入前有 AI 可见性选择。页面通过 `useFuture()` 读取仓库快照并刷新。

### 三态的实际筛选规则

| 界面 | Goal | Vision | 未关联 Goal 的 Action |
| --- | --- | --- | --- |
| 进行中 | `active` | `active` | `pending`、`active` |
| 酝酿中 | `paused` | `paused` | 当前未展示 |
| 已归档 | `completed`、`ended` | `archived` | `completed`、`abandoned` |

## 2. 文件地图与调用入口

### 表现与交互

| 文件 | 当前职责 |
| --- | --- |
| `features/future/FuturePage.tsx` | 主视图、三态筛选、详情、编辑器与终态弹窗编排；调用仓库命令与 AI 可见性确认。 |
| `features/future/FutureEditor.tsx` | 愿景／目标／行动编辑弹窗，目标首屏双字段及折叠补充项，草稿恢复。 |
| `features/future/FutureActionCard.tsx` | 行动的内联推进、体感和阻力交互。 |
| `features/future/FutureSectionTabs.tsx` | `SilkSegmentedTabs` 三态适配。 |
| `features/future/FutureProgressStream.tsx` | 把三类历史记录合并为只读时间倒序列表；**不是新的持久化模型**。 |
| `features/future/GrowthLoopCompletionDialog.tsx` | 完成／停止目标时的显式终态确认。 |
| `features/future/useFutureFormDraft.ts` | 表单草稿自动保存与恢复。 |
| `features/future/future.css` | 当前未来模块样式；约 5KB，已从旧大样式表瘦身。 |

### 数据、服务与跨模块入口

| 文件 | 当前职责 |
| --- | --- |
| `types/future.ts` | Future 全部领域实体、命令输入、快照类型。 |
| `types/models.ts` | 共享的 `ActionItem`、日记记录及行动状态等。 |
| `services/futureDomain.ts` | 空状态、日期／计量校验、进度计算、旧状态规范化。 |
| `services/futureRepository.ts` | Vault 事务读写、修订校验、级联删除、反馈、进展、来源撤权、显式从记忆创建方向。 |
| `services/futureDraftRepository.ts` | 加密草稿读取与 revision 条件保存。 |
| `hooks/useFuture.ts` | 页面快照加载、错误／锁定态和刷新。 |
| `services/diaryStorage.ts` | 存储键定义：Future 为 `vector_future_state_v1`；Actions 为共享键。 |

旧的多层反馈组件（`GoalFeedbackFields`、`PracticeFeedbackFields`、`GoalFeedbackList`、`ActionFeedbackList`、`ActionFeedbackReading`、`FeedbackDetails`、`FeedbackEditor`、`AdditionalOutcomeTargets`、`FutureDesignResults`、`GoalExecutionResults`、`GoalReview`、`futureTextRules`）在当前工作区被删除；相关职能合并到现有页面、行动卡、编辑器、统一进展流和终态弹窗。不要据旧 Git HEAD 推断它们仍在运行。

## 3. 数据模型与关系

`FutureState.schemaVersion` 当前仍为 `1`。其数组包括 `visions`、`goals`、`items`、`events`、可选的 `practiceRecords` 和 `goalFeedbackRecords`、`revisions`、`closures`、`receipts`；另有可选 `archiveOrigins`。全局 `revision` 用于状态版本控制。行动 `ActionItem` **不在** `FutureState` 中，而在共享 `K.actions`；`readFutureSnapshot()` 将两者读成一个 UI 快照。

```mermaid
flowchart LR
  V[Vision 愿景] -->|visionId| G[Goal 方向/目标]
  G -->|goalId| A[ActionItem 最小步骤]
  G --> E[ProgressEvent 明确成果]
  G --> GF[GoalFeedbackRecord 方向反馈]
  A --> AP[ActionPracticeRecord 行动实践]
  G --> R[GoalRevision / GoalClosure]
  E --> RE[receipt 幂等凭据]
  M[记忆候选显式确认] --> AO[archiveOrigins 来源关系]
  AO --> V
  AO --> G
  AO --> A
```

| 实体 | 关键字段及语义 |
| --- | --- |
| `Vision` | 文本；`active / paused / archived`；对象 `revision`；AI 可见性。 |
| `Goal` | 标题、可选 `visionId`、叙事或数量型 `measurement`、起止日期、标签；`active / paused / completed / ended`；对象 `revision`。 |
| `ActionItem` | 共享行动记录；可选 `goalId`；`pending / active / completed / abandoned` 等状态及对象 `revision`。其完整字段以 `types/models.ts` 为准。 |
| `ProgressEvent` | 用户确认的目标成果；`operationId`、`semanticKey`、来源、`valid / revoked`、替代事件和当时目标版本。 |
| `ActionPracticeRecord` | 行动结果、体感、下一步、可选原则反馈及回存过去的关联；无需目标也可存在。 |
| `GoalFeedbackRecord` | 用户对方向的 `continue / adjust / pause / complete / end` 判断；保留当时标题和版本。 |
| `GoalRevision` / `GoalClosure` | 目标修订前后快照、终态快照及相关成果。 |
| `receipts` | 按操作 ID、内容摘要和事件 ID 保证成果写入幂等。 |
| `archiveOrigins` | 从记忆显式提升为愿景／目标／行动的来源引用及指纹。 |

统一进展流目前分别投影 `practiceRecords`、`goalFeedbackRecords`、仍有效的 `events`，以 `createdAt` 逆序显示日期、推进／阻力／调整及原有结构化字段的简短副文本。**重设计不能只迁移流的 UI 而丢弃原始三类记录或旧量化成果。**

## 4. 仓库命令、事务与安全边界

- `readFutureSnapshot()` 通过 Vault 事务读取 Future 与共享 Actions；锁定时返回空状态和 `protectedVault: true`，这不是可覆盖旧数据的真正空库。
- `saveVision`、`saveGoal`、`saveFutureAction` 写入时校验文本、关联关系及对象版本。新 Goal 从 `active` 开始；已有成果后不能随意改变计量规则。编辑旧目标会留下 `GoalRevision`。
- `setGoalStatus` 校验目标版本；终态前需处理关联的待办／活跃行动，并写入 `GoalClosure`。`recordGoalFeedback` 同样校验版本，按用户决策更新状态和反馈历史；即便调整后仍为 active，也推进版本以阻断并发覆盖。
- `recordActionPractice` 写入行动反馈，但**不会自动制造 Goal 成果事件**。一键推进就是实践记录；目标量化成果须走显式 `recordOutcome`。
- `recordOutcome` 校验 `operationId`、日期、目标版本、计量方式及来源记录访问权；同一操作重复提交且内容相同返回原事件 ID，内容改变则拒绝。
- `deleteVision` 级联删除所含目标及 Future 侧依赖；`deleteGoal`、`deleteFutureAction(s)` 分别删除关联反馈和成果。删除命令校验对象版本，部分还校验全局状态版本。单项反馈／成果有对应删除命令。
- `detachFutureSources` 在来源日记删除的同一事务里断开引用；根据 `retain` 决定仅标记来源已删还是撤销成果，并同步清理 Action 关联来源。
- `saveArchiveDirection` 只响应用户显式确认的记忆提升，来源指纹用于幂等和内容变更冲突检查。
- AI 可见性由页面提交和反馈前的 `useAIVisibilityChoice` 获取，实体可存 `private / allowed` 与授权时间。重构 UI 不得把私密数据默认送给模型，也不得在锁定态把空快照当真实数据写回。
- 表单草稿经 `futureDraftRepository.ts` 的 Vault 存储和 revision 条件写入；锁定态不可读取。重设计编辑器时须保留未提交草稿恢复。

`stateFrom()` 对既有 `schemaVersion: 1` 数据中的缺失 `practiceRecords`／`goalFeedbackRecords` 规范为空数组，并做基本关系验证。历史 `outcomeTargets`、不同反馈类型、量化成果和关联来源需要在读取／展示层兼容，不应通过 UI 重构静默丢弃。

## 5. 测试与验证入口

| 层级 | 当前相关文件 |
| --- | --- |
| 组件 | `features/future/FuturePage.test.tsx`、`FutureEditor.test.tsx`、`FutureProgressStream.test.tsx` |
| 仓库与保护 | `services/futureRepository.test.ts`、`futureDraftRepository.test.ts`、`futureProtection.test.ts`、`futurePrivacy.test.ts` |
| 端到端 | `e2e/future-functional.spec.ts`、`future-mobile-navigation.spec.ts`、`future-privacy.spec.ts`、`future-layout-data.spec.ts`、`future-session.spec.ts`、`future.spec.ts` |

旧 `e2e/future-feedback-hierarchy.spec.ts` 在当前工作区已删除，因为多层反馈页面被合并。本次只做资料归档，**未运行测试**；上表是测试入口，不是通过声明。

## 6. 当前架构张力与待决策问题

以下是基于源码的分析，**不是已经实施的方案**：

1. **设计与反馈的产品边界**：当前三态导航同时承载规划与反馈。若未来要让「设计」只负责编辑、「反馈」只记录行动推进，需要决定三态是二级筛选、详情状态，还是隐藏在列表组织中。
2. **表现层统一与持久层多源**：时间线虽然统一，底层仍区分目标成果、行动实践、方向反馈。这个区分保护了语义和历史兼容，不宜直接合成单表；可以设计稳定的只读投影接口。
3. **Goal 与 Action 双存储**：UI 看起来是一张方向卡，写入常跨 Future 和共享 Actions。保存目标与第一步涉及先后两个命令，架构改造应审视失败时的部分完成体验。
4. **状态与术语映射**：界面叫「方向」「进行中／酝酿中／已归档」，代码仍是 Vision、Goal、Action 及细分终态。需明确「完成」与「停止」在反馈页的语义和可见位置。
5. **旧数据回显**：轻量编辑器默认隐藏测量及附加项，旧量化目标与历史反馈必须仍能查看和编辑，不能因首屏简化而不可达。
6. **私密与锁定态**：任何新查询、进展投影或演示路径都须经 Vault 权限边界；不能绕过私密来源和请求前后的授权复核。

## 7. 给接手 Agent 的阅读顺序与工作约束

先读 `types/future.ts`、`types/models.ts` 的 `ActionItem`，再读 `services/futureDomain.ts` 和 `services/futureRepository.ts`；随后读 `FuturePage.tsx`、`FutureEditor.tsx`、`FutureActionCard.tsx`、`FutureProgressStream.tsx`、`future.css`，最后对照测试。改架构前检查当前 `git status`，因为这些文件包含尚未提交的本地改动。

必须保留：旧 Future 数据与结构化反馈的可读性；Vault 锁定和私密边界；对象及全局 revision 冲突校验；显式用户确认；来源撤权级联；草稿恢复；成果幂等。不要把「行动实践」自动等同于「目标达成」，也不要把统一进展流误认作统一数据库表。
