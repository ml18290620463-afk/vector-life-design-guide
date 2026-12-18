import type { FC } from 'react';
import type { Language } from '../types';
import { TRANSLATIONS } from '../constants';
import { lazy, Suspense } from 'react';
import { MotionPreferences } from './appLazyComponents';
import { ENABLE_BILLING } from '../lib/featureFlags';

const PricingPage = lazy(() => import('./PricingPage').then((m) => ({ default: m.PricingPage })));

type AppOverlayLayerProps = {
  billingCheckoutReturn: unknown;
  language: Language;
  onClosePricing: () => void;
  pricingInstallId: string | null;
  pricingOpen: boolean;
};

export const AppOverlayLayer: FC<AppOverlayLayerProps> = ({
  billingCheckoutReturn,
  language,
  onClosePricing,
  pricingInstallId,
  pricingOpen,
}) => {
  const t = TRANSLATIONS[language];

  return (
    <>
      {ENABLE_BILLING && pricingOpen && (
        <Suspense fallback={null}>
          <MotionPreferences>
            <PricingPage t={t} installId={pricingInstallId} onClose={onClosePricing} />
          </MotionPreferences>
        </Suspense>
      )}
      {void billingCheckoutReturn}
    </>
  );
};
