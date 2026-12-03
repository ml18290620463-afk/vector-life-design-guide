import type { FutureEvent } from '../../types/futureDirection';
import { futureCopy } from './futureCopy';
export const newestEvents = (events: FutureEvent[]) =>
  [...events].reverse().sort((a, b) => b.createdAt - a.createdAt);
export function describeEvent(event: FutureEvent, language: 'zh' | 'en') {
  const c = futureCopy[language];
  if (event.nextStatus) return c[event.nextStatus];
  if (event.nextStep)
    return (event.previousStep ? c.adjustActionEvent : c.setActionEvent)
      .replace('{previous}', event.previousStep ?? '')
      .replace('{next}', event.nextStep);
  return event.content;
}
export function eventDate(event: FutureEvent) {
  const date = new Date(event.createdAt);
  return `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function eventSummary(event: FutureEvent, language: 'zh' | 'en') {
  const c = futureCopy[language];
  if (event.kind === 'pivot' && event.nextStep)
    return `${event.previousStep ? c.adjustActionLabel : c.setActionLabel} · ${event.nextStep}`;
  return `${c[event.kind]} · ${describeEvent(event, language)}`;
}
