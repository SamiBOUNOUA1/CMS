'use client';

import { useUser } from '@/lib/UserContext';
import { useT } from '@/lib/LanguageContext';
import { LandingPage, LandingHeader } from '@/app/components/LandingPrimitives';
import KitchenStatsWidget from './widgets/KitchenStatsWidget';
import KitchenLowStockWidget from './widgets/KitchenLowStockWidget';
import RecentRecipesWidget from './widgets/RecentRecipesWidget';

const MODULE_COLOR = '#e37400';

export default function KitchenLandingPage() {
  const { perms, loaded } = useUser();
  const t = useT();

  if (!loaded) return <LandingPage>{null}</LandingPage>;

  return (
    <LandingPage>
      <LandingHeader
        title={t.kitchenHome.title}
        subtitle={t.kitchenHome.subtitle}
        color={MODULE_COLOR}
      />

      {perms.view_kitchen && <KitchenStatsWidget />}
      {perms.view_kitchen && <KitchenLowStockWidget />}
      {perms.view_kitchen && <RecentRecipesWidget />}
    </LandingPage>
  );
}
