import type { DiaryEntry } from '../types';

// These checks can only veto a proposed fact. Positive evidence still
// requires a first-person event or a verified, correctly scoped excerpt.
const denial =
  /不属实|谎话|骗你的|不准确|不成立|这句(?:话)?(?:不对|是错的)|并非事实|不是事实|并非如此|事实相反|不是这样|不是(?:真的|真话)|并非我|说的是别人|没(?:有)?发生(?:过)?|是假的|没(?:有)?这回事|才怪|说反了|反话|讽刺|玩笑|虚构|编的|编造|瞎说|杜撰|只是(?:愿望|设想|台词|剧本|愿景|期待|举例|比喻)/;
const revision =
  /准确地说|更正|纠正一下|写错|记错|说错|收回|撤回|作废|当我没说|(?:其实|实际上|事实上|根本|最后|结果|但我|可是我)(?:我)?(?:并)?(?:没|未|不曾)|并没有|并未/;
const attribution =
  /并不是我|不是我一个人|(?:其实|实际|明明|而)是(?:我?的?)?(?:别人|同事|朋友|小.|他|她|姐姐|哥哥|团队|大家)|不是我(?:做|完成|说|拒绝)/;
const imagined =
  /梦见|梦到|只是(?:一?个)?梦|做梦|想象|梦里|排练|演练|练习说|假设|假如|如果|要是|要不然|假装/;
const reported =
  /转述|据说|听说|听别人|(?:同事|朋友|对方|他|她|别人|小.|老板|领导|家人|老师|妈妈|爸爸)(?:曾|也|对我)?(?:说|写道|提到|告诉我|声称|表示)|(?:^|[，。\s])[^我，。]{1,12}(?:说|写道|表示|告诉我)[：:，,“「"]|^[“「『"]/;
const englishCorrection =
  /^(?:(?:this|that|it) (?:is|was) (?:not true|false|a lie|a joke|a dream|made up)|I (?:lied|was wrong|did(?: not|n.t) (?:actually |really )?(?:finish|complete))|correction[: ,])/i;
const retracted = (line: string) =>
  englishCorrection.test(line) ||
  denial.test(line) ||
  revision.test(line) ||
  attribution.test(line);
const indirect = (line: string) =>
  imagined.test(line) ||
  reported.test(line) ||
  /^(?:if |suppose |I dreamt |I dreamed |.*\b(?:said|wrote|told me)[: ,])/i.test(line);
// A correction may start its own paragraph or appear in a later note.
// Require both a backward reference and a contradiction, not just a negation.
const selfCorrection =
  /^(?:我)?(?:说错|记错|写错|撤回|收回|并没有|并未|并不是|不是事实|不是真的)|^(?:以上|刚刚|这其实|那其实)/;
const pointsBack =
  /^(?:更正|纠正一下|上面|前面|刚才|那句|这句|这话|这不|那不|[这那](?:只)?是|其实|实际上|事实|我收回|同一次请求|才怪|根本|并非|不[，,]|不是这样|说的是别人|是假的|没(?:有)?发生过|没(?:有)?这回事|开玩笑|说反了|当我没说)/;
const unrealized =
  /打算|下周|下次|明天|计划|将要|准备|应该|可能|也许|好像|似乎|本来想|想说|希望能|就好了|还没发生|还没做|还没说|只是在想|(?:没(?:有)?|未)(?:真正)?付诸(?:行动|实践)|(?:吗|么|不成)[。！!]*$|[?？]/;

// Do not split off a trailing correction. Only detach a next step after checking
// the whole statement. Keep the scope narrow so unrelated evidence is intact.
function statement(line: string) {
  if (retracted(line) || indirect(line)) return '';
  if (/^我(?:已经)?换了工作[，。！!]/.test(line) && !/[没未不否]/.test(line)) {
    line = line.replace(
      /([，。！!])\s*(?:以后|接下来)(?:我)?(?:得|需要|要|打算|计划)[^，。！？?]*。?$/,
      (_, mark) => (mark === '，' ? '' : mark),
    );
  }
  return line.replace(/([。！!])\s*(?:下一步|接下来)(?:该|我该)?(?:怎么办|怎么做)[？?]$/, '$1');
}

export function personalStatement(text: string) {
  return !!text && statement(text) === text && !/[?？]/.test(text);
}
export function occurredStatement(text: string) {
  return personalStatement(text) && !unrealized.test(text);
}

interface Part {
  part: string;
  content: string;
  recorded: number;
}

function isBlockIntro(line: string) {
  return (
    (/[:：]$/.test(line) && (indirect(line) || unrealized.test(line))) ||
    /^(?:假设|假如|如果|转述|计划|排练|梦里)$/.test(line) ||
    (reported.test(line) && /(?:说|写道|表示|告诉我)[，,]?$/.test(line))
  );
}

// Work only on parts from entryEvidenceInRange. Inaccessible notes must not
// influence a decision, even by suppressing a valid observation.
export function evidenceLines(entry: DiaryEntry) {
  // Some imports use a separate title to introduce a quote or a hypothetical.
  const title = entry.title?.trim() ?? '';
  if (isBlockIntro(title)) return [];
  const parts: Part[] = [{ part: '', content: entry.content, recorded: entry.createdAt }];
  if (entry.reflection)
    parts.push({
      part: 'reflection',
      content: entry.reflection,
      recorded: entry.updatedAt ?? entry.createdAt,
    });
  for (const s of entry.supplements ?? [])
    parts.push({ part: 'note:' + s.id, content: s.content, recorded: s.createdAt });
  const lines: { part: string; index: number; text: string; recorded: number }[] = [];
  for (const { part, content, recorded } of parts) {
    let quotedBlock = false;
    for (const [index, raw] of content
      .replace(/(^|\n)(我以前(?:认为|以为|优先考虑)[^，。\n]+[，,])\s*\n\s*(?=现在我)/g, '$1$2')
      .split(/\n+|[；;](?=(?:另|又|今天|\d{1,4}[年月/-]))/)
      .entries()) {
      const line = raw.trim();
      if (!line) continue;
      if (isBlockIntro(line)) quotedBlock = true;
      if (quotedBlock) continue;
      // Keep a tombstone so repeated corrections cannot erase the prior
      // unrelated event. An ambiguous correction across fields fails closed.
      if (
        englishCorrection.test(line) ||
        ((pointsBack.test(line) || selfCorrection.test(line)) &&
          (retracted(line) || imagined.test(line))) ||
        /^(?:这|那|这句|这话)?(?:是真的|属实|真有这回事)吗[？?]?$/.test(line)
      ) {
        const previous = lines.at(-1);
        if (previous && previous.part !== part) return [];
        if (previous) previous.text = '';
        continue;
      }
      lines.push({ part, index, recorded, text: statement(line) });
    }
  }
  return lines.filter((l) => l.text && !/[?？]/.test(l.text));
}

// A full statement of intent or a negative self-description may itself be a
// valid memory. A shortened excerpt must never lose that qualification.
export function supportsExcerpt(text: string, quote: string) {
  if (!text.includes(quote) || !personalStatement(text)) return false;
  if (text.trim() === quote.trim()) return true;
  const after = text.slice(text.indexOf(quote) + quote.length);
  if (/(?:换了工作|独立完成了[^，。]{1,30})$/.test(quote) && /^[\p{L}\p{N}]/u.test(after))
    return false;
  const before =
    text
      .slice(0, text.indexOf(quote))
      .split(/[。！？\n]/)
      .pop() ?? '';
  if (
    /没(?:有)?|不是|并非|未曾|不曾|不想|不会|不(?:太|怎么|再|那么|大|一定|可能|完全)?$|未$|想要|希望|以为|听到|[“「『"]/.test(
      before,
    ) ||
    unrealized.test(before)
  )
    return false;
  if (!unrealized.test(quote) && unrealized.test(text)) return false;
  return true;
}

export function advanceStatement(text: string) {
  return statement(text.trim());
}
