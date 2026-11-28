// Price-free view of an order's menu (order.lineGroups), for team members assigned
// to an event. Never include unitPrice, option/pack prices or margins here.

export type EventMenuItem = {
  name: string;
  category: string;
  notes: string;
  subItems: string[];
  options: string[];
  packItems: string[];
};

export type EventMenuGroup = {
  label: string;
  count: number;
  items: EventMenuItem[];
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toMenu(lineGroups: any[] | undefined | null): EventMenuGroup[] {
  return (lineGroups || [])
    .map(g => ({
      label: g?.label || '',
      count: g?.count ?? 1,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      items: (g?.items || []).map((it: any) => ({
        name: it?.name || '',
        category: it?.category || '',
        notes: it?.notes || '',
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        subItems: (it?.subItems || []).map((s: any) => s?.name).filter(Boolean),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        options: (it?.selectedOptions || []).map((o: any) => o?.name).filter(Boolean),
        packItems: (it?.packItems || [])
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .filter((p: any) => !p?.removed)
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .map((p: any) => p?.name)
          .filter(Boolean),
      })).filter((it: EventMenuItem) => it.name),
    }))
    .filter(g => g.items.length > 0);
}
