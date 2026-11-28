'use client';

import type { EventMenuGroup } from '@/lib/eventMenu';

// Read-only, price-free menu of an event (from /api/manager/events/[id] → order.menu).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function EventMenu({ menu, t }: { menu: EventMenuGroup[] | undefined; t: any }) {
  const tm = t.myCalendar || {};
  if (!menu || menu.length === 0) {
    return <p className="text-sm text-g-text-3 m-0">{tm.noMenu || 'No menu items yet.'}</p>;
  }
  const showGroupHeaders = menu.length > 1 || !!menu[0]?.label;

  return (
    <div className="flex flex-col gap-4">
      {menu.map((group, gi) => (
        <div key={gi}>
          {showGroupHeaders && (
            <div className="text-[13px] font-semibold text-g-text mb-1.5">
              {group.label || `#${gi + 1}`}
              {group.count > 1 && <span className="font-normal text-g-text-2"> × {group.count}</span>}
            </div>
          )}
          <ul className="list-none m-0 p-0 flex flex-col gap-2">
            {group.items.map((item, ii) => {
              const extras = [...item.subItems, ...item.packItems];
              return (
                <li key={ii} className="flex gap-2.5 items-start">
                  <span className="w-1.5 h-1.5 rounded-full bg-google-blue flex-shrink-0 mt-[7px]" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-sm text-g-text">
                      {item.name}
                      {item.category && <span className="text-xs text-g-text-3"> · {item.category}</span>}
                    </div>
                    {extras.length > 0 && (
                      <div className="text-xs text-g-text-2 mt-0.5">
                        {(tm.includes || 'Includes')}: {extras.join(', ')}
                      </div>
                    )}
                    {item.options.length > 0 && (
                      <div className="text-xs text-g-text-2 mt-0.5">+ {item.options.join(', ')}</div>
                    )}
                    {item.notes && <div className="text-xs text-g-text-3 italic mt-0.5">{item.notes}</div>}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
