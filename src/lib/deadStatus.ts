// Order statuses that mean the event won't happen. Status names are tenant-configured,
// so custom ones like "Annulée" or "Lost" are matched by name. Safe to import client-side.
export const DEAD_STATUS = /cancel|annul|lost|perdu|reject|refus|declin/i;

export const isDeadStatus = (status?: string | null) => DEAD_STATUS.test(status || '');

/** Mongo filter for orders whose event is still going ahead. */
export const LIVE_ORDER_FILTER = { status: { $not: DEAD_STATUS } };
