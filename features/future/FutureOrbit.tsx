import { SilkIllustration } from '../../components/silk/SilkIllustration';

export function FutureOrbit({ direction }: { direction: boolean }) {
  return <SilkIllustration className="future-orbit" shape={direction ? 'direction' : 'progress'} />;
}
