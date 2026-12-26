// Match complete claims, never a fragment of an attributed or qualified statement.
// Callers also check the original paragraph and subsequent corrections.
export const absoluteRefusal =
  /^我(?:从来|一直|向来|总是|根本|从|一次[也都])(?:没有|没|不会|不)(?:拒绝|婉拒)(?:过)?(?:别人|他人|任何人)?(?:的)?(?:任何)?(?:请求|邀请|要求)?[。！!]*$/;

const activity =
  /^(?:的)?(?:每天|每周|都|在)*(?:学|练|跑|晨跑|夜跑|写|读|做|画|记录|训练|运动|坚持|打卡|阅读|锻炼|早起|早睡|骑行|健身|弹琴|游泳|冥想|跳绳|散步|瑜伽)/;
export function sustainedActivity(text: string) {
  if (/没|未|不|无法|放弃|中断|做(?:噩|恶)?梦|失眠|生病|只想|以为|据称|或许|据传/.test(text))
    return false;
  const match = text.match(
    /^(?:(?:我)?([^，。！？；,;\s]{1,24}?)(?:这件?事)?[，,])?我?(?:已经)?(坚持|连续|持续)了?(?:整整)?[一二两三四五六七八九十\d]+(?:周|个月|年)([^，。！？；,;\s]*)[。！!]*$/,
  );
  if (!match || !text.includes('我')) return false;
  const [, topic, verb, tail] = match;
  if (topic) return !tail && activity.test(topic) && /[，,]我|^我/.test(text);
  return text.startsWith('我') && !!tail && (verb === '坚持' || activity.test(tail));
}
const partialCompletion =
  /部分|一点|一半|一小段|一小步|[一二两三四五六七八九十百千\d]+分之|而已|罢了|就好|百分之|[%％]|没能|并非|未完成|其中|片段|局部|少量|小半|大半|不到|据称|据传|尚未|说谎|谣言/;
export function underPressure(text: string) {
  if (partialCompletion.test(text)) return false;
  return /^(?:我在压力下|(?:我?顶着(?:很大)?压力|压力很大)[，,]我|顶着(?:很大)?压力[，,](?=还是|仍))(?:也|仍然?|还是)?(?:按时)?(?:(?:完成了|做完了|交了|交完了)[^，。！？；,;\s]+|把[^，。！？；,;\s]+(?:做完|完成|交)了)[。！!]*$/.test(
    text,
  );
}
export function independentCompletion(text: string) {
  if (partialCompletion.test(text) || /[“「」”]/.test(text)) return false;
  if (
    /^I (?:completed|finished) (?:this|the|my) [a-z]+(?: [a-z]+){0,4} (?:entirely )?(?:on my own|by myself|independently)[.!]?$/i.test(
      text,
    )
  )
    return !/\b(?:half|part|portion|some|not|only|almost|percent|quarter|third|never|with|except|if|but|without)\b/i.test(
      text,
    );
  return (
    /^(?:这次)?我(?:曾经|曾)?(?:独立|自己一个人|一个人)完成了[^，。！？,；;\s]{1,48}[。！!]*$/.test(
      text,
    ) ||
    (/^[\u4e00-\u9fff]{1,24}(?:从头到尾都)?是我(?:一个人|独立)完成的[。！!]*$/.test(text) &&
      !/不|没|未|哪|假|谎|以为|觉得|猜|说|听|传|声称|认为|好像|并非|希望|想|难道/.test(text))
  );
}
