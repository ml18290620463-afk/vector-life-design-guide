export function eventDate(event: { createdAt: number }) {
  const date = new Date(event.createdAt);
  const two = (value: number) => String(value).padStart(2, '0');
  const year = date.getFullYear() === new Date().getFullYear() ? '' : date.getFullYear() + '-';
  return (
    year +
    two(date.getMonth() + 1) +
    '-' +
    two(date.getDate()) +
    ' ' +
    two(date.getHours()) +
    ':' +
    two(date.getMinutes())
  );
}
