import { SilkSegmentedTabs } from '../../components/silk/SilkSegmentedTabs';

export type FutureSection = 'active' | 'incubating' | 'archived';

export function FutureSectionTabs({ section, onChange }: { section: FutureSection; onChange: (section: FutureSection) => void }) {
  return <SilkSegmentedTabs
    className="future-primary-tabs"
    label="未来方向"
    tabs={[{ id: 'active', label: '进行中' }, { id: 'incubating', label: '酝酿中' }, { id: 'archived', label: '已归档' }]}
    value={section}
    onChange={onChange}
  />;
}
