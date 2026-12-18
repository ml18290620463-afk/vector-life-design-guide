import { useEffect, useState } from 'react';

export const useCommandPaletteToggle = (enabled: boolean) => {
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setPaletteOpen(false);
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);

  return { paletteOpen: enabled && paletteOpen, setPaletteOpen };
};
