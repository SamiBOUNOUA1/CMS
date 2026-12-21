'use client';

import { useUser } from '@/lib/UserContext';
import { useT } from '@/lib/LanguageContext';
import { LandingPage, LandingHeader, LandingGrid } from '@/app/components/LandingPrimitives';
import RevenueKpisWidget from './widgets/RevenueKpisWidget';
import UpcomingEventsWidget from './widgets/UpcomingEventsWidget';
import RecentOrdersWidget from './widgets/RecentOrdersWidget';
import OverdueInvoicesWidget from './widgets/OverdueInvoicesWidget';
import MyEventsWidget from './widgets/MyEventsWidget';

const MODULE_COLOR = '#1a73e8';

export default function OrderManagementLandingPage() {
  const { perms, loaded } = useUser();
  const t = useT();

  if (!loaded) return <LandingPage>{null}</LandingPage>;

  const canSeeMyEvents =
    perms.update_flow_status || perms.check_event_materials || perms.manage_event_materials;
  const useSidebar = Boolean(canSeeMyEvents);

  return (
    <LandingPage wide={useSidebar}>
      <LandingHeader
        title={t.orderManagementHome.title}
        subtitle={t.orderManagementHome.subtitle}
        color={MODULE_COLOR}
      />

      {perms.view_reports && <RevenueKpisWidget />}

      <LandingGrid sidebar={useSidebar}>
        <div>
          {perms.view_calendar && <UpcomingEventsWidget />}
          {perms.view_orders && <RecentOrdersWidget />}
          {perms.view_invoices && <OverdueInvoicesWidget />}
        </div>
        {useSidebar && (
          <div>
            <MyEventsWidget />
          </div>
        )}
      </LandingGrid>
    </LandingPage>
  );
}
