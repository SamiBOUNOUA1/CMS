'use client';

import { useUser } from '@/lib/UserContext';
import { useT } from '@/lib/LanguageContext';
import { LandingPage, LandingHeader } from '@/app/components/LandingPrimitives';
import InventoryStatsWidget from './widgets/InventoryStatsWidget';
import LowStockWidget from './widgets/LowStockWidget';
import SuppliersWidget from './widgets/SuppliersWidget';
import WarehousesWidget from './widgets/WarehousesWidget';

const MODULE_COLOR = '#137333';

export default function InventoryLandingPage() {
  const { perms, loaded } = useUser();
  const t = useT();

  if (!loaded) return <LandingPage>{null}</LandingPage>;

  return (
    <LandingPage>
      <LandingHeader
        title={t.inventoryHome.title}
        subtitle={t.inventoryHome.subtitle}
        color={MODULE_COLOR}
      />

      {perms.view_inventory && <InventoryStatsWidget />}
      {perms.view_inventory && <LowStockWidget />}
      {perms.view_suppliers && <SuppliersWidget />}
      {perms.view_warehouses && <WarehousesWidget />}
    </LandingPage>
  );
}
