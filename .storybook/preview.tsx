import React from 'react';
import type { Preview } from '@storybook/react-vite';

import '../index.css';
import '../styles/design-tokens.css';

document.documentElement.classList.add('light');

const preview: Preview = {
  parameters: {
    controls: {
      matchers: { color: /(background|color)$/i, date: /Date$/i },
    },
    backgrounds: {
      default: 'light',
      values: [{ name: 'light', value: '#fafbff' }],
    },
    a11y: {
      // Treat every detected violation as a real signal — matches the
      // axe-playwright posture in `e2e/visual.spec.ts`.
      test: 'error',
    },
    layout: 'centered',
  },
  decorators: [
    (Story, ctx) => {
      if (ctx.parameters.layout === 'fullscreen') return <Story />;
      return (
        <div
          style={{
            minHeight: '100vh',
            background: 'var(--ds-page)',
            padding: '2rem',
            fontFamily: 'ui-sans-serif, system-ui, sans-serif',
          }}
        >
          <Story />
        </div>
      );
    },
  ],
};

export default preview;
