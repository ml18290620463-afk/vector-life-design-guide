import type { FC } from 'react';
import type { Language } from '../types';
import { TRANSLATIONS } from '../constants';
import { PricingPage } from './PricingPage';
import { ENABLE_BILLING } from '../lib/featureFlags';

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
        <PricingPage t={t} installId={pricingInstallId} onClose={onClosePricing} />
      )}
      {void billingCheckoutReturn}
    </>
  );
};
