// @ts-nocheck
// Side effects of moving an order into a new status. Shared by the order PATCH route
// and the payments route (which auto-confirms on the first payment) so the two can't drift.
import { Client, CompanySettings, Event, OrderStatusConfig, FlowTemplate } from '@/lib/models';
import { isDeadStatus } from '@/lib/deadStatus';

const DEFAULT_STATUSES = [
  { name: 'new',       label: 'New',       color: '#5f6368', triggerEvent: false, isSystem: true, sortOrder: 0 },
  { name: 'confirmed', label: 'Confirmed', color: '#137333', triggerEvent: true,  isSystem: true, sortOrder: 1 },
  { name: 'completed', label: 'Completed', color: '#1a73e8', triggerEvent: false, isSystem: true, sortOrder: 2 },
  { name: 'cancelled', label: 'Cancelled', color: '#d93025', triggerEvent: false, isSystem: true, sortOrder: 3 },
];

export async function ensureDefaultOrderStatuses() {
  for (const s of DEFAULT_STATUSES) {
    await OrderStatusConfig.findOneAndUpdate(
      { name: s.name },
      { $setOnInsert: s },
      { upsert: true }
    );
  }
}

// For screens that show an order's status: only seeds defaults when the tenant has none.
export async function listOrderStatuses() {
  const find = () => OrderStatusConfig.find().sort({ sortOrder: 1, createdAt: 1 }).lean();
  const statuses = await find();
  if (statuses.length) return statuses;
  await ensureDefaultOrderStatuses();
  return find();
}

// Settings documents created before this option existed have no value: treat them as enabled.
export async function isOrderStepperEnabled() {
  const company = await CompanySettings.findOne({}).select('orderStepperEnabled').lean();
  return company?.orderStepperEnabled !== false;
}

// Statuses that must never be overwritten by an automatic transition — they are either
// already past confirmation or a deliberate end state.
const TERMINAL_STATUSES = ['confirmed', 'completed', 'cancelled'];

export function canAutoConfirm(order) {
  return !TERMINAL_STATUSES.includes(order.status);
}

async function ensureClient(order) {
  let client = await Client.findOne({ phone: order.clientPhone });
  if (!client) {
    client = await Client.create({
      name: order.clientName,
      email: order.clientEmail || '',
      phone: order.clientPhone,
    });
  }
  return client._id;
}

// If the status the order just moved into is configured with triggerEvent, create the
// calendar Event (with its flow instance) unless the order already has one.
// Mutates order.event; the caller is responsible for saving the order.
export async function applyStatusEventTrigger(order, statusName) {
  const statusConfig = await OrderStatusConfig.findOne({ name: statusName });
  if (!statusConfig?.triggerEvent || order.event) return;

  const template = await FlowTemplate.findOne({ eventTypeKey: order.eventType, isActive: true }).lean();
  const instanceSteps = template?.steps?.length
    ? template.steps
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((s, i) => ({ label: s.label, description: s.description || '', sortOrder: i, status: 'pending' }))
    : [];

  const event = await Event.create({
    client: await ensureClient(order),
    eventDate: order.eventDate,
    eventType: order.eventType,
    guestCount: order.guestCount,
    tableCount: order.tableCount,
    startTime: order.startTime,
    eventLocation: order.eventLocation,
    notes: order.notes,
    status: 'confirmed',
    flowInstance: template
      ? { templateId: template._id, templateName: template.name, steps: instanceSteps }
      : { steps: [] },
  });
  order.event = event._id;
}

// Mirrors the order's status onto its linked Event. A cancelled order keeps its Event (history
// and flow steps) but marks it cancelled, which removes it from calendars and event lists.
// Moving back to "new" leaves it hidden until the order is confirmed again.
export async function syncEventStatus(order) {
  if (!order.event) return;
  const event = typeof order.event.save === 'function' ? order.event : await Event.findById(order.event);
  if (!event) return;

  let next = event.status;
  if (isDeadStatus(order.status)) next = 'cancelled';
  else if (event.status === 'cancelled' && order.status !== 'new') {
    next = order.status === 'completed' ? 'completed' : 'confirmed';
  }
  if (next !== event.status) {
    event.status = next;
    await event.save();
  }
}
