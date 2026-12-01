import type { DiaryEntry, Principle } from '../../types';
import type { FutureState } from '../../types/future';

export type DemoLanguage = 'zh' | 'en';
export type DemoText = { zh: string; en: string };
export type DemoEntry = {
  id: string;
  date: string;
  title: DemoText;
  content: DemoText;
  private: boolean;
};
export type DemoDirection = {
  id: string;
  title: DemoText;
  step: DemoText;
  status: 'active' | 'archived';
  progress: { date: string; kind: 'advance' | 'obstacle'; text: DemoText }[];
};
export type DemoSeed = {
  entries: DemoEntry[];
  principles: DemoText[];
  directions: DemoDirection[];
  conversation: { role: 'user' | 'avatar'; text: DemoText }[];
};
const pair = (zh: string, en: string): DemoText => ({ zh, en });
const entry = (
  id: string,
  date: string,
  title: DemoText,
  content: DemoText,
  privateEntry = false,
): DemoEntry => ({ id, date, title, content, private: privateEntry });

export const demoSeedData: DemoSeed = {
  entries: [
    entry(
      'd01',
      '2026-05-12',
      pair('离开熟悉的岗位', 'Leaving the familiar role'),
      pair(
        '今天第一次认真写下：我想做自己的产品。兴奋和不安同时存在。',
        'Today I wrote down that I want to make my own product. Excitement and unease coexist.',
      ),
    ),
    entry(
      'd02',
      '2026-05-29',
      pair('方向还不清楚', 'The direction is unclear'),
      pair(
        '我总想先看清终点才出发，结果整周没有迈出一步。',
        'I wanted to see the finish line before starting and took no step all week.',
      ),
    ),
    entry(
      'd03',
      '2026-06-14',
      pair('一次小访谈', 'One small interview'),
      pair(
        '和一位朋友聊她如何保存生活里的重要片段。她说，记录本身就能让她慢下来。',
        'I asked a friend how she saves meaningful moments. She said recording helps her slow down.',
      ),
    ),
    entry(
      'd04',
      '2026-06-27',
      pair('没有发出的担忧', 'An unshared worry'),
      pair(
        '我担心离开稳定工作会让家人失望。这件事暂时只留给自己。',
        'I worry that leaving a stable job will disappoint my family. This stays with me for now.',
      ),
      true,
    ),
    entry(
      'd05',
      '2026-07-08',
      pair('第一个原型', 'The first prototype'),
      pair(
        '用纸画完了一页流程。它很粗糙，却让我终于有了可以讨论的东西。',
        'I drew a one-page flow. It was rough, but finally gave me something to discuss.',
      ),
    ),
    entry(
      'd06',
      '2026-07-23',
      pair('被打断的一周', 'A disrupted week'),
      pair(
        '连着三天开会后，晚上再也没有力气做项目。不是不在乎，而是精力见底了。',
        'After three days of meetings I had no energy left for the project. I still care; I was depleted.',
      ),
    ),
    entry(
      'd07',
      '2026-08-09',
      pair('缩小下一步', 'Making the next step smaller'),
      pair(
        '把“做完产品”改成“请两个人试用一页原型”，阻力一下小了。',
        'I replaced “finish the product” with “ask two people to try one page.” It felt manageable.',
      ),
    ),
    entry(
      'd08',
      '2026-08-26',
      pair('第一次试用', 'The first trial'),
      pair(
        '两位试用者都在同一个地方停住了。我没有解释，先把卡住的位置记下来。',
        'Both testers stopped at the same point. I recorded it before trying to explain.',
      ),
    ),
    entry(
      'd09',
      '2026-09-11',
      pair('给自己留白', 'Making room'),
      pair(
        '我发现连续推进四天后需要一天真正的休息。休息也是节奏的一部分。',
        'I need a real day of rest after four days of work. Rest is part of the rhythm.',
      ),
    ),
    entry(
      'd10',
      '2026-09-25',
      pair('一次私下谈话', 'A private conversation'),
      pair(
        '和伴侣谈到了财务缓冲期。细节不需要进入任何 AI 讨论。',
        'I discussed our financial runway with my partner. The details do not belong in any AI discussion.',
      ),
      true,
    ),
    entry(
      'd11',
      '2026-10-07',
      pair('找到表达方式', 'Finding the words'),
      pair(
        '有人说，这个小工具让她更容易回看自己做过的选择。我想继续验证这件事。',
        'Someone said the tool helped her revisit her choices. I want to test this further.',
      ),
    ),
    entry(
      'd12',
      '2026-10-21',
      pair('阻力不是失败', 'Resistance is not failure'),
      pair(
        '今天没能按计划完成访谈，但把提纲缩成三个问题后，我愿意再试。',
        'I missed the interview, but reducing the guide to three questions made me willing to retry.',
      ),
    ),
    entry(
      'd13',
      '2026-11-05',
      pair('稳定的小节奏', 'A steady rhythm'),
      pair(
        '每周两次、每次四十五分钟的推进，比以前的冲刺更可靠。',
        'Two 45-minute sessions each week work better than bursts of effort.',
      ),
    ),
    entry(
      'd14',
      '2026-11-18',
      pair('下一次试用', 'The next trial'),
      pair(
        '邀请了第三位试用者。现在的目标不是证明自己对，而是发现哪里还不顺。',
        'I invited a third tester. My goal is to find friction, not prove I am right.',
      ),
    ),
  ],
  principles: [
    pair('先做小一步，再用真实反馈调整。', 'Take a small step, then adjust from real feedback.'),
    pair(
      '精力是设计约束，休息也是持续推进的一部分。',
      'Energy is a design constraint; rest supports steady progress.',
    ),
    pair(
      '遇到阻力时缩小动作，不急着否定方向。',
      'When blocked, shrink the action before abandoning the direction.',
    ),
  ],
  directions: [
    {
      id: 'f01',
      title: pair('做一个帮助人回看选择的产品', 'Build a product for revisiting choices'),
      step: pair('邀请第三位试用者体验一页原型', 'Ask a third tester to try one page'),
      status: 'active',
      progress: [
        {
          date: '2026-11-18',
          kind: 'advance',
          text: pair('发出试用邀请', 'Sent the trial invitation'),
        },
        {
          date: '2026-10-21',
          kind: 'obstacle',
          text: pair(
            '访谈提纲太长，缩成三个问题',
            'The interview guide was too long; reduced it to three questions',
          ),
        },
        {
          date: '2026-08-26',
          kind: 'advance',
          text: pair('完成两位用户的首次试用', 'Completed the first trial with two users'),
        },
        {
          date: '2026-07-08',
          kind: 'advance',
          text: pair('画出一页原型', 'Drew a one-page prototype'),
        },
      ],
    },
    {
      id: 'f02',
      title: pair('重建可持续的工作节奏', 'Build a sustainable working rhythm'),
      step: pair('本周保留两次 45 分钟专注时间', 'Keep two 45-minute focus sessions this week'),
      status: 'active',
      progress: [
        {
          date: '2026-11-05',
          kind: 'advance',
          text: pair('连续三周保持每周两次', 'Kept two sessions a week for three weeks'),
        },
        {
          date: '2026-09-11',
          kind: 'obstacle',
          text: pair(
            '连续工作后疲惫，安排完整休息日',
            'Felt depleted after consecutive workdays; added a rest day',
          ),
        },
        {
          date: '2026-08-09',
          kind: 'advance',
          text: pair('把目标拆成小步骤', 'Split the goal into small steps'),
        },
      ],
    },
    {
      id: 'f03',
      title: pair('完成一份完整商业计划', 'Finish a full business plan'),
      step: pair('先搁置，等待真实使用反馈', 'Paused until real usage feedback arrives'),
      status: 'archived',
      progress: [
        {
          date: '2026-09-30',
          kind: 'obstacle',
          text: pair('提前规划过多，决定归档', 'Planning too early; decided to archive'),
        },
        {
          date: '2026-06-18',
          kind: 'advance',
          text: pair('整理了最初的方向假设', 'Collected initial hypotheses'),
        },
      ],
    },
  ],
  conversation: [
    {
      role: 'user',
      text: pair('我总担心进度太慢。', 'I keep worrying that I am moving too slowly.'),
    },
    {
      role: 'avatar',
      text: pair(
        '五月你写过“想看清终点才出发”，到十一月已完成两次试用并邀请第三位。你提炼的原则是“先做小一步，再用真实反馈调整”。也许可以先看这周是否完成一次 45 分钟的访谈准备，而不是拿整个产品衡量今天。',
        'In May you wrote that you wanted to see the finish line before starting. By November you had completed two trials and invited a third tester. Your principle is to take a small step and adjust from real feedback. This week, perhaps measure one 45-minute interview preparation session rather than the whole product.',
      ),
    },
  ],
};

export function projectDemoEntries(language: DemoLanguage): DiaryEntry[] {
  return demoSeedData.entries.map((item) => ({
    id: item.id,
    title: item.title[language],
    content: item.content[language],
    createdAt: Date.parse(`${item.date}T12:00:00Z`),
    tags: [],
    isLocked: false,
    aiVisibility: item.private ? 'private' : 'allowed',
  }));
}
export function projectDemoPrinciples(language: DemoLanguage): Principle[] {
  return demoSeedData.principles.map((text, index) => ({
    id: `p${index + 1}`,
    text: text[language],
    year: 2026,
    createdAt: Date.parse('2026-11-01T12:00:00Z'),
    showOnHome: false,
  }));
}
export function projectDemoFuture(language: DemoLanguage): FutureState {
  const now = Date.parse('2026-11-18T12:00:00Z');
  return {
    schemaVersion: 2,
    revision: 1,
    directions: demoSeedData.directions.map((item) => ({
      id: item.id,
      title: item.title[language],
      currentStep: { text: item.step[language], updatedAt: now },
      aiVisibility: 'allowed',
      status: item.status === 'archived' ? 'paused' : 'active',
      createdAt: now,
      updatedAt: now,
    })),
    events: demoSeedData.directions.flatMap((item) =>
      item.progress.map((progress, index) => ({
        id: `${item.id}-e${index}`,
        directionId: item.id,
        kind: progress.kind,
        content: progress.text[language],
        createdAt: Date.parse(`${progress.date}T12:00:00Z`),
      })),
    ),
  };
}
