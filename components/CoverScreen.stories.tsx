import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { CoverScreen } from './CoverScreen';

const meta = {
  title: 'Screens/CoverScreen',
  component: CoverScreen,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    backgrounds: { default: 'light' },
  },
  argTypes: {
    language: { control: 'select', options: ['zh', 'en'] },
  },
  args: {
    onStart: fn(),
    onSetLanguage: fn(),
    language: 'zh',
  },
} satisfies Meta<typeof CoverScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const English: Story = {
  args: { language: 'en' },
};
