// @ts-nocheck
'use client';

import { useState, useEffect, useCallback } from 'react';
import { format } from '@/lib/dateFormat';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useIsMobile } from '@/lib/useIsMobile';
import { useT, useCurrency } from '@/lib/LanguageContext';
import { btnFilled, btnOutline, fmt } from '@/app/components/FormPrimitives';
import Modal, { ConfirmDialog } from '@/app/components/Modal';
import { useToast } from '@/app/components/Toast';
import { StepLineItems, defaultGroupItem, defaultLineGroup } from '@/app/components/LineItemsStep';
import { itemLineTotal, lineGroupsTotal } from '@/lib/pricing';
import { StepStaff, defaultStaff } from '@/app/components/StaffStep';
import PackingChecklistModal from '@/app/components/PackingChecklistModal';
import OrderEmailsPanel from '@/app/components/OrderEmailsPanel';
import { useUser } from '@/lib/UserContext';
import { formatMoneyOrDash } from '@/lib/money';
import { SkeletonDetail } from '@/app/components/Skeleton';
import { GroupIcon, PlaceIcon, RestaurantIcon, TagIcon } from '@/app/components/Icons';
import InvoiceStatusBadge from '@/app/components/InvoiceStatusBadge';
import OrderStatusStepper from '@/app/components/OrderStatusStepper';
import IssueInvoiceModal from '@/app/components/IssueInvoiceModal';
import UblExportButton from '@/app/components/UblExportButton';
import { computeVatBreakdown, totalsFromBreakdown } from '@/lib/vat';
import { isDeadStatus } from '@/lib/deadStatus';

const EVENT_TYPE_ICONS = {
  wedding: '💍', corporate: '🏢', birthday: '🎂',
  gala: '✨', conference: '🎤', buffet: '🍽️', other: '📋',
};

// Responsibility labels for event team members (mirrors ASSIGNEE_ROLES in models.ts)
const ASSIGNEE_ROLE_LABELS = {
  manager: 'Manager', materials: 'Materials', kitchen: 'Kitchen',
  staff: 'Staff', logistics: 'Logistics', other: 'Other',
};
const ASSIGNEE_ROLES = Object.keys(ASSIGNEE_ROLE_LABELS);

const formatCurrency = (n: number | null | undefined, cur = '€') => formatMoneyOrDash(n, cur);

function avatarColor(name = '') {
  const colors = ['#1a73e8', '#137333', '#d93025', '#f9ab00', '#9c27b0', '#00838f', '#e91e63', '#546e7a'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + hash * 31;
  return colors[Math.abs(hash) % colors.length];
}

const ORDER_TABS = ['overview', 'menu', 'kitchen', 'payments', 'quotes'];

const btnOutlineSmall = 'inline-flex items-center justify-center bg-transparent text-google-blue border border-g-border rounded-full py-1.5 px-3.5 text-[13px] font-medium cursor-pointer';
const iconBtn = 'inline-flex items-center justify-center w-8 h-8 rounded-lg bg-g-bg text-g-text-2 cursor-pointer border-none no-underline';

export default function OrderDetailPage() {
  const { id } = useParams();
  const isMobile = useIsMobile();
  const t = useT();
  const td = t.orderDetail;
  const currency = useCurrency();

  const [order, setOrder] = useState(null);
  const [quotes, setQuotes] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [payableTotal, setPayableTotal] = useState(null);
  const [issueOpen, setIssueOpen] = useState(false);
  const [statuses, setStatuses] = useState([]);
  const [stepperEnabled, setStepperEnabled] = useState(false);
  const [pendingStatus, setPendingStatus] = useState(null);
  const [changingStatus, setChangingStatus] = useState(false);
  const [eventTypeConfigs, setEventTypeConfigs] = useState([]);
  const [products, setProducts] = useState([]);
  const [staffRolesConfig, setStaffRolesConfig] = useState([]);
  const [loading, setLoading] = useState(true);
  const { perms } = useUser();

  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [saving, setSaving] = useState(false);

  const [orderLineGroups, setOrderLineGroups] = useState([defaultLineGroup()]);
  const [orderStaff, setOrderStaff] = useState([defaultStaff('')]);
  const [editingItems, setEditingItems] = useState(false);
  const [editingStaff, setEditingStaff] = useState(false);
  const [savingItems, setSavingItems] = useState(false);
  const [savingStaff, setSavingStaff] = useState(false);

  const [editingDiscount, setEditingDiscount] = useState(false);
  const [discountInput, setDiscountInput] = useState(0);
  const [savingDiscount, setSavingDiscount] = useState(false);

  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [generatingQuote, setGeneratingQuote] = useState(false);
  const [deleteQuoteId, setDeleteQuoteId] = useState(null);

  const [payments, setPayments] = useState([]);
  const [addPaymentOpen, setAddPaymentOpen] = useState(false);
  const [deletingPaymentId, setDeletingPaymentId] = useState(null);

  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [managers, setManagers] = useState([]);
  const [teamRows, setTeamRows] = useState([]); // [{ user: id, role }]
  const [savingTeam, setSavingTeam] = useState(false);

  const [kitchenEnabled, setKitchenEnabled] = useState(false);
  const [kitchenDishes, setKitchenDishes] = useState([]);

  const showNotification = useToast();

  // Active section tab, kept in the URL hash so refresh/back returns to it.
  const [tab, setTab] = useState('overview');
  useEffect(() => {
    const h = window.location.hash.slice(1);
    if (ORDER_TABS.includes(h)) setTab(h);
  }, []);
  const selectTab = (key) => {
    setTab(key);
    window.history.replaceState(null, '', `#${key}`);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [orderRes, paymentsRes] = await Promise.all([
        fetch(`/api/orders/${id}`),
        fetch(`/api/orders/${id}/payments`),
      ]);
      if (!orderRes.ok) throw new Error();
      const data = await orderRes.json();
      const paymentsData = paymentsRes.ok ? await paymentsRes.json() : { payments: [] };
      setOrder(data.order);
      setQuotes(data.quotes || []);
      setInvoices(data.invoices || []);
      setPayableTotal(typeof data.payableTotal === 'number' ? data.payableTotal : null);
      setStatuses(data.statuses || []);
      setStepperEnabled(data.stepperEnabled === true);
      setPayments(paymentsData.payments || []);
      setEditForm({
        clientName: data.order.clientName, clientEmail: data.order.clientEmail,
        clientPhone: data.order.clientPhone || '',
        eventDate: data.order.eventDate ? data.order.eventDate.slice(0, 10) : '',
        eventType: data.order.eventType, guestCount: data.order.guestCount,
        tableCount: data.order.tableCount || '', startTime: data.order.startTime || '',
        eventLocation: data.order.eventLocation || '',
        notes: data.order.notes || '', externalNotes: data.order.externalNotes || '',
      });
      setOrderLineGroups(data.order.lineGroups?.length ? data.order.lineGroups : [defaultLineGroup()]);
      setOrderStaff(data.order.staffAssignments || []);
    } catch {
      showNotification(td.loadFailed, 'error');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetch('/api/event-type-configs').then(r => r.json()).then(d => setEventTypeConfigs((d.configs || []).filter(c => c.isActive)));
    fetch('/api/products').then(r => r.json()).then(d => setProducts((d.products || []).filter(p => p.isActive !== false)));
    fetch('/api/settings/staff-roles').then(r => r.json()).then(d => setStaffRolesConfig(d.roles || []));
    fetch('/api/admin/managers').then(r => r.ok ? r.json() : { managers: [] }).then(d => setManagers(d.managers || []));
    fetch('/api/settings/modules').then(r => r.ok ? r.json() : { modules: [] }).then(d => {
      const km = (d.modules || []).find(m => m.id === 'kitchen');
      if (km?.isEnabled) {
        setKitchenEnabled(true);
        fetch(`/api/orders/${id}/kitchen-requirements`).then(r => r.ok ? r.json() : { requirements: [] }).then(d2 => setKitchenDishes(d2.dishes || []));
      }
    });
    loadData();
  }, [loadData]);

  const statusMap = Object.fromEntries(statuses.map(s => [s.name, s]));

  const handleStatusChange = async (newStatus) => {
    try {
      const res = await fetch(`/api/orders/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: newStatus }) });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setOrder(data.order); setQuotes(data.quotes || []);
      // Completing an order can auto-record a payment for the outstanding balance.
      if (newStatus === 'completed') {
        fetch(`/api/orders/${id}/payments`).then(r => r.ok ? r.json() : null).then(d => { if (d) setPayments(d.payments || []); }).catch(() => {});
      }
      showNotification(td.statusUpdated);
    } catch { showNotification(td.statusUpdateFailed, 'error'); }
  };

  const confirmStatusChange = async () => {
    setChangingStatus(true);
    await handleStatusChange(pendingStatus);
    setChangingStatus(false);
    setPendingStatus(null);
  };

  const handleSaveOrder = async () => {
    setSaving(true);
    try {
      const activeConfig = eventTypeConfigs.find(c => c.key === editForm.eventType);
      const isTableMode = activeConfig?.countMode === 'tables';
      const tableCapacity = activeConfig?.tableCapacity || 10;
      const payload = { ...editForm, guestCount: isTableMode ? Number(editForm.tableCount) * tableCapacity : Number(editForm.guestCount), tableCount: isTableMode ? Number(editForm.tableCount) : undefined };
      const res = await fetch(`/api/orders/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setOrder(data.order); setEditing(false); showNotification(td.saved);
    } catch { showNotification(td.saveFailed, 'error'); } finally { setSaving(false); }
  };

  const handleSaveItems = async () => {
    setSavingItems(true);
    try {
      const res = await fetch(`/api/orders/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lineGroups: orderLineGroups }) });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setOrder(data.order); setEditingItems(false); showNotification(td.itemsSaved);
      if (kitchenEnabled) {
        fetch(`/api/orders/${id}/kitchen-requirements`).then(r => r.ok ? r.json() : { requirements: [] }).then(d2 => setKitchenDishes(d2.dishes || []));
      }
    } catch { showNotification(td.saveFailed, 'error'); } finally { setSavingItems(false); }
  };

  const handleSaveStaff = async () => {
    setSavingStaff(true);
    try {
      const staffWithTotals = orderStaff.map(sa => ({ ...sa, lineTotal: +((Number(sa.count) || 1) * (Number(sa.hours) || 0) * (Number(sa.ratePerHour) || 0)).toFixed(2) }));
      const res = await fetch(`/api/orders/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ staffAssignments: staffWithTotals }) });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setOrder(data.order); setEditingStaff(false); showNotification(td.staffSaved);
    } catch { showNotification(td.saveFailed, 'error'); } finally { setSavingStaff(false); }
  };

  const handleSaveDiscount = async () => {
    setSavingDiscount(true);
    try {
      const res = await fetch(`/api/orders/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ discountAmount: Number(discountInput) || 0 }) });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setOrder(data.order); setEditingDiscount(false); showNotification(td.discountSaved);
    } catch { showNotification(td.saveFailed, 'error'); } finally { setSavingDiscount(false); }
  };

  const handleGenerateQuote = async (pricingForm) => {
    setGeneratingQuote(true);
    try {
      const res = await fetch('/api/quotes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId: id, validUntil: pricingForm.validUntil || undefined, taxRate: Number(pricingForm.taxRate), serviceVatRate: pricingForm.serviceVatRate === '' ? null : Number(pricingForm.serviceVatRate), clientNotes: pricingForm.clientNotes, internalNotes: pricingForm.internalNotes }) });
      if (!res.ok) throw new Error();
      await loadData(); setQuoteModalOpen(false); showNotification(td.quoteGenerated);
    } catch { showNotification(td.quoteGenerateFailed, 'error'); } finally { setGeneratingQuote(false); }
  };

  const handleDeleteQuote = async (qid) => {
    try {
      const res = await fetch(`/api/quotes/${qid}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      await loadData(); showNotification(td.quoteDeleted);
    } catch { showNotification(td.quoteDeleteFailed, 'error'); }
    setDeleteQuoteId(null);
  };

  const handleAddPayment = async (formData) => {
    try {
      const res = await fetch(`/api/orders/${id}/payments`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(formData) });
      const data = await res.json();
      if (!res.ok) {
        if (data.error === 'overpayment') return { error: td.addPaymentDialog.overpaymentError };
        return { error: td.paymentAddFailed };
      }
      await loadData(); setAddPaymentOpen(false); showNotification(td.paymentAdded);
      return {};
    } catch { return { error: td.paymentAddFailed }; }
  };

  const handleDeletePayment = async (pid) => {
    try {
      const res = await fetch(`/api/orders/${id}/payments/${pid}`, { method: 'DELETE' });
      if (res.status === 409) { showNotification(t.invoices.paymentOnInvoice, 'error'); setDeletingPaymentId(null); return; }
      if (!res.ok) throw new Error();
      await loadData(); showNotification(td.paymentDeleted);
    } catch { showNotification(td.paymentDeleteFailed, 'error'); }
    setDeletingPaymentId(null);
  };

  const openTeamModal = () => {
    setTeamRows((order.assignees || []).map(a => ({ user: a.user?._id || a.user || '', role: a.role || 'manager' })));
    setTeamModalOpen(true);
  };
  const addTeamRow = () => setTeamRows(rows => [...rows, { user: '', role: 'manager' }]);
  const updateTeamRow = (idx, field, value) => setTeamRows(rows => rows.map((r, i) => i === idx ? { ...r, [field]: value } : r));
  const removeTeamRow = (idx) => setTeamRows(rows => rows.filter((_, i) => i !== idx));

  const handleSaveTeam = async () => {
    setSavingTeam(true);
    try {
      const assignees = teamRows.filter(r => r.user).map(r => ({ user: r.user, role: r.role || 'manager' }));
      const res = await fetch(`/api/orders/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ assignees }) });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setOrder(data.order); setTeamModalOpen(false); showNotification(td.team.updated);
    } catch { showNotification(td.team.updateFailed, 'error'); } finally { setSavingTeam(false); }
  };

  if (loading) return <SkeletonDetail cards={4} />;
  if (!order) return <div className="p-10 text-google-red">Order not found.</div>;

  const sc = statusMap[order.status];
  const statusBg = sc?.color ? sc.color + '22' : 'var(--google-bg)';
  const statusFg = sc?.color || 'var(--google-text-secondary)';
  const activeConfig = eventTypeConfigs.find(c => c.key === (editing ? editForm.eventType : order.eventType));
  const isTableMode = activeConfig?.countMode === 'tables';
  const tableCapacity = activeConfig?.tableCapacity || 10;
  const hasMenuItems = order.lineGroups?.some(g => g.items?.some(i => i.name));
  // Payments are measured against the invoice / active quote total TTC (server-computed).
  const orderTotal = payableTotal ?? (order.totalAmount || 0);
  const activeQuote = quotes.find(q => q.isActive);
  const openInvoice = invoices.find(inv => inv.type === 'invoice' && inv.status !== 'cancelled');
  const paidAmount = +payments.reduce((s, p) => s + p.amount, 0).toFixed(2);
  const remainingAmount = +(orderTotal - paidAmount).toFixed(2);
  const orderItemsTotal = lineGroupsTotal(order.lineGroups, i => !!i.name);
  const orderStaffTotal = (order.staffAssignments || []).reduce((sum, sa) => sum + Number(sa.count) * Number(sa.hours) * Number(sa.ratePerHour), 0);

  const paymentStatusColors = {
    'unpaid':         { bg: 'var(--google-bg)', fg: 'var(--google-text-secondary)' },
    'partially-paid': { bg: 'var(--google-yellow-light)', fg: 'var(--google-yellow)' },
    'fully-paid':     { bg: 'var(--google-green-light)', fg: 'var(--google-green)' },
  };
  const psc = paymentStatusColors[order.paymentStatus] || paymentStatusColors['unpaid'];
  const cardCls = 'bg-g-surface rounded-2xl border border-g-border shadow-google-1 mb-6 overflow-hidden';
  const showStepper = stepperEnabled && statuses.length > 0;
  const pendingConfig = pendingStatus ? statusMap[pendingStatus] : null;
  const removesEvent = !!pendingStatus && !!order.event && isDeadStatus(pendingStatus) && !isDeadStatus(order.status);
  // What the server will do on top of changing the status, so the user knows before confirming.
  const statusChangeNotes = pendingStatus ? [
    removesEvent && td.stepper.removesEventNote,
    pendingStatus === 'completed' && remainingAmount > 0 && td.stepper.autoPaymentNote(formatCurrency(remainingAmount, currency)),
    pendingConfig?.triggerEvent && !order.event && td.stepper.createsEventNote,
    order.status === 'completed' && td.stepper.reopenNote,
  ].filter(Boolean) : [];

  return (
    <div className="max-w-[900px] mx-auto px-4 py-5 sm:px-6 sm:py-8">
      <ConfirmDialog
        open={!!pendingStatus}
        title={td.stepper.confirmTitle}
        body={<>
          {td.stepper.confirmBody(sc?.label || order.status, pendingConfig?.label || pendingStatus)}
          {statusChangeNotes.map(note => <span key={note} className="block mt-2 font-medium text-g-text">{note}</span>)}
        </>}
        cancelLabel={td.stepper.cancel}
        confirmLabel={td.stepper.confirm}
        danger={pendingStatus === 'cancelled' || removesEvent}
        busy={changingStatus}
        onCancel={() => { if (!changingStatus) setPendingStatus(null); }}
        onConfirm={confirmStatusChange}
      />

      <ConfirmDialog
        open={!!deleteQuoteId}
        title={td.deleteQuoteDialog.title}
        body={td.deleteQuoteDialog.body}
        cancelLabel={td.deleteQuoteDialog.cancel}
        confirmLabel={td.deleteQuoteDialog.delete}
        onCancel={() => setDeleteQuoteId(null)}
        onConfirm={() => handleDeleteQuote(deleteQuoteId)}
      />

      <ConfirmDialog
        open={!!deletingPaymentId}
        title={td.deletePaymentDialog.title}
        body={td.deletePaymentDialog.body}
        cancelLabel={td.deletePaymentDialog.cancel}
        confirmLabel={td.deletePaymentDialog.delete}
        onCancel={() => setDeletingPaymentId(null)}
        onConfirm={() => handleDeletePayment(deletingPaymentId)}
      />

      {addPaymentOpen && (
        <AddPaymentModal t={t} onClose={() => setAddPaymentOpen(false)} onSave={handleAddPayment} currency={currency} maxAmount={remainingAmount} />
      )}

      <Modal
        open={teamModalOpen}
        onClose={() => setTeamModalOpen(false)}
        title={td.team.title}
        widthCls="max-w-[480px]"
        footer={<>
          <button onClick={() => setTeamModalOpen(false)} className={btnOutline}>{td.team.cancel}</button>
          <button onClick={handleSaveTeam} disabled={savingTeam} className={btnFilled}>{savingTeam ? '…' : td.team.save}</button>
        </>}
      >
        {teamRows.length === 0 && (
          <p className="mb-4 text-sm text-g-text-3 italic">{td.team.noneYet}</p>
        )}
        <div className="flex flex-col gap-2.5 mb-4">
          {teamRows.map((row, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <select value={row.user} onChange={e => updateTeamRow(idx, 'user', e.target.value)}
                className="flex-1 min-w-0 py-2.5 px-3 border border-g-border rounded-lg text-sm text-g-text bg-g-surface outline-none focus:border-google-blue">
                <option value="">{td.team.selectUser}</option>
                {managers.map(m => <option key={m._id} value={m._id}>{m.name} ({m.email})</option>)}
              </select>
              <select value={row.role} onChange={e => updateTeamRow(idx, 'role', e.target.value)}
                className="w-[130px] flex-shrink-0 py-2.5 px-3 border border-g-border rounded-lg text-sm text-g-text bg-g-surface outline-none focus:border-google-blue">
                {ASSIGNEE_ROLES.map(r => <option key={r} value={r}>{td.team.roles[r] ?? ASSIGNEE_ROLE_LABELS[r]}</option>)}
              </select>
              <button onClick={() => removeTeamRow(idx)} className={iconBtn} title={td.team.remove} aria-label={td.team.remove}>✕</button>
            </div>
          ))}
        </div>
        <button onClick={addTeamRow} className={btnOutlineSmall + ' mb-2'}>{td.team.addPerson}</button>
        {managers.length === 0 && <p className="m-0 text-xs text-google-yellow">{td.team.noUsers}</p>}
      </Modal>

      {issueOpen && (
        <IssueInvoiceModal t={t} orderId={id} onClose={() => setIssueOpen(false)}
          onIssued={(inv) => { setIssueOpen(false); showNotification(t.invoices.issue.issued(inv.invoiceNumber)); loadData(); }} />
      )}

      {quoteModalOpen && (
        <GenerateQuoteModal t={t} order={order} itemsTotal={orderItemsTotal} staffTotal={orderStaffTotal} quotes={quotes}
          generating={generatingQuote} onClose={() => setQuoteModalOpen(false)} onGenerate={handleGenerateQuote} currency={currency} />
      )}

      {/* Back + flow link */}
      <div className="flex items-center justify-between mb-5 gap-3 flex-wrap">
        <Link href="/orders" className="text-[13px] text-google-blue no-underline inline-flex items-center gap-1">← {td.back}</Link>
        <div className="flex items-center gap-2 flex-wrap">
        <UblExportButton href={`/api/orders/${id}/ubl`} buttonStyle={{ padding: '8px 16px', fontSize: 13 }} />
        {(perms.manage_flow_templates || perms.update_flow_status) && (
          <Link href={`/orders/${id}/flow`} className="inline-flex items-center gap-1.5 py-2 px-4 bg-g-surface border border-g-border rounded-lg no-underline text-[13px] text-g-text font-medium">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" className="text-g-text-2">
              <path d="M3 5h2V3c-1.1 0-2 .9-2 2zm0 8h2v-2H3v2zm4 8h2v-2H7v2zm-4-4h2v-2H3v2zm10-16H7v2h6V1zm6 0v2h2c0-1.1-.9-2-2-2zM5 21v-2H3c0 1.1.9 2 2 2zm-2-4h2v-2H3v2zM21 7h2V5h-2v2zm0 8h2v-2h-2v2zm0-4h2v-2h-2v2zm0 8c1.1 0 2-.9 2-2h-2v2zM7 5h2V3H7v2zm6 16h-2v2h2v-2zm4 0h-2v2h2v-2zm2-18v2h2c0-1.1-.9-2-2-2z" />
            </svg>
            {t.orderFlow.title}
          </Link>
        )}
        </div>
      </div>

      {/* Order header: always visible above the tabs */}
      <div className={`${cardCls} !mb-4`}>
        <div className="py-5 px-6 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full flex items-center justify-center text-white font-medium text-lg flex-shrink-0" style={{ background: avatarColor(order.clientName) }}>
              {(order.clientName || '?')[0].toUpperCase()}
            </div>
            <div>
              <div className="text-lg font-medium text-g-text">{order.clientName}</div>
              <div className="text-[13px] text-g-text-2">{order.clientEmail}{order.clientPhone ? ` · ${order.clientPhone}` : ''}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {perms.edit_orders && !showStepper ? (
              <select value={order.status} onChange={e => {
                  // Removing the event must be confirmed, even without the stepper.
                  const next = e.target.value;
                  if (order.event && isDeadStatus(next) && !isDeadStatus(order.status)) setPendingStatus(next);
                  else handleStatusChange(next);
                }}
                className="border-none rounded-full py-1.5 px-3.5 text-[13px] font-medium cursor-pointer outline-none appearance-none"
                style={{ background: statusBg, color: statusFg }}>
                {statuses.map(s => <option key={s.name} value={s.name}>{s.label}</option>)}
              </select>
            ) : (
              <span className="rounded-full py-1.5 px-3.5 text-[13px] font-medium" style={{ background: statusBg, color: statusFg }}>{sc?.label || order.status}</span>
            )}
            <span className="rounded-full py-1.5 px-3.5 text-[13px] font-medium" style={{ background: psc.bg, color: psc.fg }}>
              {remainingAmount > 0 ? `${td.balance}: ${formatCurrency(remainingAmount, currency)}` : (td.paymentStatus[order.paymentStatus] || order.paymentStatus)}
            </span>
          </div>
        </div>
      </div>

      {showStepper && (
        <div className={`${cardCls} !mb-4 py-3 px-4 sm:py-4 sm:px-6`}>
          <OrderStatusStepper
            statuses={statuses}
            current={order.status}
            canEdit={!!perms.edit_orders}
            onSelect={setPendingStatus}
            labels={td.stepper}
          />
        </div>
      )}

      {/* Section tabs */}
      <div role="tablist" className="flex gap-1 mb-6 border-b border-g-border overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
        {[
          { key: 'overview', label: td.tabs.overview },
          { key: 'menu', label: td.tabs.menu },
          ...(kitchenEnabled ? [{ key: 'kitchen', label: td.tabs.kitchen, count: kitchenDishes.length }] : []),
          { key: 'payments', label: td.tabs.payments, count: payments.length },
          { key: 'quotes', label: td.tabs.quotes, count: quotes.length },
        ].map(tb => (
          <button
            key={tb.key}
            role="tab"
            aria-selected={tab === tb.key}
            onClick={() => selectTab(tb.key)}
            className={`px-4 py-2.5 -mb-px text-sm font-medium whitespace-nowrap cursor-pointer border-b-2 transition-colors ${
              tab === tb.key ? 'text-google-blue border-google-blue' : 'text-g-text-2 border-transparent hover:text-g-text'
            }`}
          >
            {tb.label}
            {tb.count > 0 && <span className="ms-1.5 text-xs rounded-full bg-g-bg text-g-text-2 px-1.5 py-px">{tb.count}</span>}
          </button>
        ))}
      </div>

      {tab === 'overview' && (<>
      {/* Event details */}
      <div className={cardCls}>
        <div className="py-4 px-6 border-b border-g-border flex items-center justify-between">
          <h2 className="text-base font-medium text-g-text m-0">{td.detailsSection}</h2>
          {perms.edit_orders && !editing && (
            <button onClick={() => setEditing(true)} className={btnOutlineSmall}>{td.editOrder}</button>
          )}
        </div>

        <div className="py-5 px-6">
          {editing ? (
            <EditOrderForm form={editForm} setForm={setEditForm} eventTypeConfigs={eventTypeConfigs} isTableMode={isTableMode} tableCapacity={tableCapacity} t={t} />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
              <FieldView label={td.fields.eventType} value={`${EVENT_TYPE_ICONS[order.eventType] || ''} ${t.eventTypes[order.eventType] || order.eventType}`} />
              <FieldView label={td.fields.eventDate} value={order.eventDate ? format(new Date(order.eventDate), 'dd MMM yyyy') : '—'} />
              <FieldView label={td.fields.guests} value={order.tableCount ? td.fields.tablesValue(order.tableCount, order.guestCount) : td.fields.guestsValue(order.guestCount)} />
              <FieldView label={td.fields.startTime} value={order.startTime || '—'} />
              <FieldView label={td.fields.location} value={order.eventLocation || '—'} />
              {order.notes && <div className="sm:col-span-2"><FieldView label={td.fields.notes} value={order.notes} /></div>}
              {order.externalNotes && <div className="sm:col-span-2"><FieldView label={td.fields.externalNotes} value={order.externalNotes} /></div>}
            </div>
          )}
          {editing && (
            <div className="flex gap-2 mt-5">
              <button onClick={handleSaveOrder} disabled={saving} className={btnFilled} style={{ opacity: saving ? 0.7 : 1 }}>{saving ? '…' : td.saveOrder}</button>
              <button onClick={() => setEditing(false)} className={btnOutline}>{td.cancelEdit}</button>
            </div>
          )}
        </div>

        {order.event && (
          <div className="py-4 px-6 border-t border-g-border bg-google-green-light">
            <div className="text-xs font-semibold text-google-green uppercase tracking-wide mb-1.5">{td.event}</div>
            <div className="text-sm text-g-text">
              {t.eventTypes[order.event.eventType] || order.event.eventType} · {order.event.eventDate ? format(new Date(order.event.eventDate), 'dd MMM yyyy') : '—'} · {td.fields.guestsValue(order.event.guestCount)}
            </div>
            {order.event.eventLocation && (
              <div className="text-[13px] text-g-text-2 mt-0.5 flex items-center gap-1"><PlaceIcon size={14} /> {order.event.eventLocation}</div>
            )}
          </div>
        )}
        {!order.event && (
          <div className="py-3.5 px-6 border-t border-g-border bg-google-yellow-light">
            <div className="text-[13px] text-google-yellow">{td.noEvent}</div>
          </div>
        )}
      </div>

      {/* Assigned team */}
      <div className={cardCls}>
        <div className="py-4 px-6 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="text-g-text-2 mt-0.5"><GroupIcon size={20} /></span>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-g-text-2 uppercase tracking-wide mb-1.5">{td.team.title}</div>
              {(order.assignees || []).length > 0 ? (
                <div className="flex flex-col gap-1.5">
                  {order.assignees.map((a, i) => (
                    <div key={a.user?._id || i} className="text-[15px] font-medium text-g-text flex items-center gap-2 flex-wrap">
                      <span className="rounded-full py-0.5 px-2 text-[11px] font-semibold bg-google-blue-light text-google-blue">{td.team.roles[a.role] ?? ASSIGNEE_ROLE_LABELS[a.role] ?? a.role}</span>
                      {a.user?.name || '—'}
                      {a.user?.email && <span className="font-normal text-g-text-2 text-[13px]">{a.user.email}</span>}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-sm text-g-text-3 italic">{td.team.none}</div>
              )}
            </div>
          </div>
          {perms.edit_orders && (
            <button onClick={openTeamModal} className={btnOutlineSmall}>
              {(order.assignees || []).length > 0 ? td.team.manage : td.team.assign}
            </button>
          )}
        </div>
      </div>

      <OrderEmailsPanel orderId={String(id)} className={cardCls} />

      </>)}

      {tab === 'menu' && (<>
      {/* Menu & Items */}
      <div className={cardCls}>
        <div className="py-4 px-6 border-b border-g-border flex items-center justify-between">
          <h2 className="text-base font-medium text-g-text m-0">{td.menuSection}</h2>
          {perms.edit_orders && !editingItems && <button onClick={() => setEditingItems(true)} className={btnOutlineSmall}>{td.editItems}</button>}
        </div>
        <div className="py-4 px-6">
          {editingItems ? (
            <>
              <StepLineItems
                form={{ lineGroups: orderLineGroups }}
                setForm={updater => { if (typeof updater === 'function') { setOrderLineGroups(prev => updater({ lineGroups: prev }).lineGroups); } else { setOrderLineGroups(updater.lineGroups); } }}
                errors={{}} products={products} isMobile={isMobile} tn={t.newQuote} isTableMode={isTableMode} currency={currency}
              />
              <div className="flex gap-2 mt-4">
                <button onClick={handleSaveItems} disabled={savingItems} className={btnFilled} style={{ opacity: savingItems ? 0.7 : 1 }}>{savingItems ? '…' : td.saveItems}</button>
                <button onClick={() => { setEditingItems(false); setOrderLineGroups(order.lineGroups?.length ? order.lineGroups : [defaultLineGroup()]); }} className={btnOutline}>{td.cancelEdit}</button>
              </div>
            </>
          ) : (
            <MenuItemsReadView
              groups={order.lineGroups || []}
              currency={currency}
              emptyLabel={td.noMenuItems}
              orderId={id}
              canEdit={!!perms.edit_orders}
              onPackingSaved={loadData}
              td={td}
            />
          )}
        </div>
      </div>

      {/* Staff */}
      <div className={cardCls}>
        <div className="py-4 px-6 border-b border-g-border flex items-center justify-between">
          <h2 className="text-base font-medium text-g-text m-0">{td.staffSection}</h2>
          {perms.edit_orders && !editingStaff && <button onClick={() => setEditingStaff(true)} className={btnOutlineSmall}>{td.editStaff}</button>}
        </div>
        <div className="py-4 px-6">
          {editingStaff ? (
            <>
              <StepStaff
                form={{ staffAssignments: orderStaff }}
                setForm={updater => { if (typeof updater === 'function') { setOrderStaff(prev => updater({ staffAssignments: prev }).staffAssignments); } else { setOrderStaff(updater.staffAssignments); } }}
                isMobile={isMobile} tn={t.newQuote} currency={currency} staffRoles={staffRolesConfig.filter(r => r.isActive)}
              />
              <div className="flex gap-2 mt-4">
                <button onClick={handleSaveStaff} disabled={savingStaff} className={btnFilled} style={{ opacity: savingStaff ? 0.7 : 1 }}>{savingStaff ? '…' : td.saveStaff}</button>
                <button onClick={() => { setEditingStaff(false); setOrderStaff(order.staffAssignments?.length ? order.staffAssignments : [defaultStaff('')]); }} className={btnOutline}>{td.cancelEdit}</button>
              </div>
            </>
          ) : (
            <StaffReadView assignments={order.staffAssignments || []} currency={currency} emptyLabel={td.noStaff} staffRolesMap={Object.fromEntries(staffRolesConfig.map(r => [r.key, r.label]))} />
          )}
        </div>
      </div>

      {/* Travel */}
      {order.travelPrice > 0 && (
        <div className={cardCls}>
          <div className="py-4 px-6 border-b border-g-border">
            <h2 className="text-base font-medium text-g-text m-0">{td.travelSection}</h2>
          </div>
          <div className="py-4 px-6 flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-2.5">
              <span className="text-g-text-2 flex"><PlaceIcon size={20} /></span>
              <span className="text-[15px] font-medium text-g-text">{order.travelRegion || '—'}</span>
            </div>
            <div className="flex flex-col items-end gap-0.5">
              <span className="text-[11px] font-semibold text-g-text-3 uppercase tracking-wide">{td.travelFee}</span>
              <span className="text-lg font-semibold text-g-text">{formatCurrency(order.travelPrice, currency)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Discount */}
      <div className={cardCls}>
        <div className="py-4 px-6 border-b border-g-border flex items-center justify-between">
          <h2 className="text-base font-medium text-g-text m-0">{td.discountSection}</h2>
          {perms.edit_orders && !editingDiscount && (
            <button onClick={() => { setDiscountInput(order.discountAmount || 0); setEditingDiscount(true); }} className={btnOutlineSmall}>{td.editDiscount}</button>
          )}
        </div>
        <div className="py-4 px-6">
          {editingDiscount ? (
            <>
              <div className="mb-3.5">
                <label className="text-xs font-medium text-g-text-2 block mb-1">{td.discountLabel} ({currency})</label>
                <input type="number" min="0" step="0.01" value={discountInput} onChange={e => setDiscountInput(e.target.value)}
                  className="py-2.5 px-3.5 border border-g-border rounded-lg text-sm outline-none text-g-text bg-g-surface w-[200px] focus:border-google-blue" autoFocus />
              </div>
              <div className="flex gap-2">
                <button onClick={handleSaveDiscount} disabled={savingDiscount} className={btnFilled} style={{ opacity: savingDiscount ? 0.7 : 1 }}>{savingDiscount ? '…' : td.saveDiscount}</button>
                <button onClick={() => setEditingDiscount(false)} className={btnOutline}>{td.cancelEdit}</button>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2.5">
              <span className="text-g-text-2 flex"><TagIcon size={20} /></span>
              <span className="text-[15px] font-medium" style={{ color: order.discountAmount > 0 ? 'var(--google-red)' : 'var(--google-text-tertiary)' }}>
                {order.discountAmount > 0 ? `– ${formatCurrency(order.discountAmount, currency)}` : td.noDiscount}
              </span>
            </div>
          )}
        </div>
      </div>

      </>)}

      {tab === 'kitchen' && kitchenEnabled && (<>
      {/* Kitchen Requirements */}
      {kitchenDishes.length > 0 ? (
        <div className={cardCls}>
          <div className="py-4 px-6 border-b border-g-border">
            <h2 className="text-base font-medium text-g-text m-0 flex items-center gap-2"><span className="text-g-text-2 flex"><RestaurantIcon size={18} /></span>{td.kitchenRequirementsSection}</h2>
          </div>
          <div className="py-2">
            {kitchenDishes.map((dish, di) => (
              <div key={dish.productId} style={{ borderTop: di > 0 ? '1px solid var(--google-border)' : undefined }}>
                {/* Dish header */}
                <div className="flex items-center gap-2 px-6 py-3">
                  <span className="text-[13px] font-semibold text-g-text" style={{ fontFamily: "'Google Sans'" }}>{dish.productName}</span>
                  <span className="text-[11px] text-g-text-3 bg-g-bg rounded-full px-2 py-px">× {dish.count}</span>
                </div>
                {/* Ingredients table */}
                <div className="px-6 pb-3 overflow-x-auto">
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, fontFamily: "'Google Sans'" }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--google-border)' }}>
                        <th style={{ textAlign: 'start', paddingBlock: '4px', paddingInlineStart: 0, paddingInlineEnd: 8, color: 'var(--google-text-tertiary)', fontWeight: 500, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{td.kitchenReqIngredient}</th>
                        <th style={{ textAlign: 'end', padding: '4px 8px', color: 'var(--google-text-tertiary)', fontWeight: 500, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{td.kitchenReqNeeded}</th>
                        <th style={{ textAlign: 'end', padding: '4px 8px', color: 'var(--google-text-tertiary)', fontWeight: 500, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{td.kitchenReqInStock}</th>
                        <th style={{ textAlign: 'end', paddingBlock: '4px', paddingInlineStart: 8, paddingInlineEnd: 0, color: 'var(--google-text-tertiary)', fontWeight: 500, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{td.kitchenReqToAdd}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dish.ingredients.map(ing => {
                        const sufficient = ing.currentStock >= ing.needed;
                        return (
                          <tr key={ing.stockItemId} style={{ borderBottom: '1px solid var(--google-border)' }}>
                            <td style={{ paddingBlock: '7px', paddingInlineStart: 0, paddingInlineEnd: 8, color: 'var(--google-text-primary)' }}>{ing.name}</td>
                            <td style={{ textAlign: 'end', padding: '7px 8px', color: 'var(--google-text-secondary)' }}>{ing.needed} {ing.unit}</td>
                            <td style={{ textAlign: 'end', padding: '7px 8px', color: sufficient ? 'var(--google-green)' : 'var(--google-yellow)', fontWeight: 500 }}>{ing.currentStock} {ing.unit}</td>
                            <td style={{ textAlign: 'end', paddingBlock: '7px', paddingInlineStart: 8, paddingInlineEnd: 0, color: ing.toAdd > 0 ? 'var(--google-red)' : 'var(--google-green)', fontWeight: 600 }}>
                              {ing.toAdd > 0 ? `+ ${ing.toAdd} ${ing.unit}` : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className={cardCls}>
          <div className="py-10 px-6 text-center text-sm text-g-text-3">{td.kitchenReqEmpty}</div>
        </div>
      )}
      </>)}

      {tab === 'payments' && (<>
      {/* Payment Summary */}
      <div className={cardCls}>
        <div className="py-4 px-6 border-b border-g-border flex items-center justify-between gap-3 flex-wrap">
          <h2 className="text-base font-medium text-g-text m-0">{td.paymentSummary}</h2>
          <span className="rounded-full py-1 px-3 text-xs font-semibold" style={{ background: psc.bg, color: psc.fg }}>
            {td.paymentStatus[order.paymentStatus] || order.paymentStatus}
          </span>
        </div>
        {order.discountAmount > 0 && (
          <div className="py-2.5 px-6 border-b border-g-border flex justify-between items-center">
            <span className="text-[13px] text-g-text-2">{td.discountLabel}</span>
            <span className="text-[13px] font-semibold text-google-red">– {formatCurrency(order.discountAmount, currency)}</span>
          </div>
        )}
        <div className="py-5 px-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { label: td.orderTotal, value: formatCurrency(orderTotal, currency), color: 'var(--google-text-primary)' },
            { label: td.paidAmount, value: formatCurrency(paidAmount, currency), color: 'var(--google-green)' },
            { label: td.remainingAmount, value: formatCurrency(remainingAmount, currency), color: remainingAmount > 0 ? 'var(--google-yellow)' : 'var(--google-green)' },
          ].map(({ label, value, color }) => (
            <div key={label} className="text-center py-3">
              <div className="text-[11px] font-semibold text-g-text-3 uppercase tracking-wide mb-1.5">{label}</div>
              <div className="text-[22px] font-semibold" style={{ color }}>{value}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Payments management */}
      <div className={cardCls}>
        <div className="py-4 px-6 border-b border-g-border flex items-center justify-between gap-3 flex-wrap">
          <h2 className="text-base font-medium text-g-text m-0">{td.paymentsSection}</h2>
          {perms.edit_orders && remainingAmount > 0 && (
            <button onClick={() => setAddPaymentOpen(true)} className={btnFilled}>{td.addPayment}</button>
          )}
        </div>
        {payments.length === 0 ? (
          <div className="py-10 px-6 text-center text-g-text-2 text-sm">{td.noPayments}</div>
        ) : (
          <div>
            {payments.map((payment, i) => (
              <div key={payment._id} className="flex items-center py-3.5 px-6 gap-3" style={{ borderTop: i > 0 ? '1px solid var(--google-border)' : 'none' }}>
                <div className="flex-1">
                  <div className="text-sm font-medium text-g-text">
                    {td.addPaymentDialog.methods[payment.paymentMethod] || payment.paymentMethod}
                    {payment.reference ? <span className="font-normal text-g-text-2"> · {payment.reference}</span> : null}
                  </div>
                  <div className="text-xs text-g-text-3 mt-0.5">
                    {payment.paymentDate ? format(new Date(payment.paymentDate), 'dd MMM yyyy') : '—'}
                    {payment.notes ? ` · ${payment.notes}` : ''}
                  </div>
                </div>
                <div className="font-semibold text-[15px] text-google-green flex-shrink-0">{formatCurrency(payment.amount, currency)}</div>
                <Link href={`/orders/${id}/payments/${payment._id}/receipt`} target="_blank" className={`${iconBtn} text-google-blue flex-shrink-0`} title={td.printReceipt}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M19 8H5c-1.66 0-3 1.34-3 3v6h4v4h12v-4h4v-6c0-1.66-1.34-3-3-3zm-3 11H8v-5h8v5zm3-7c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm-1-9H6v4h12V3z" /></svg>
                </Link>
                {perms.edit_orders && (
                  <button onClick={() => setDeletingPaymentId(payment._id)} className={`${iconBtn} text-google-red flex-shrink-0`} title={td.deletePaymentDialog.title}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" /></svg>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      </>)}

      {tab === 'quotes' && perms.view_invoices && (
      <div className={cardCls}>
        <div className="py-4 px-6 border-b border-g-border flex items-center justify-between gap-3 flex-wrap">
          <h2 className="text-base font-medium text-g-text m-0">{t.invoices.orderSection}</h2>
          {perms.issue_invoices && !openInvoice && (
            <div className="flex items-center gap-2">
              {!activeQuote && <span className="text-xs text-google-yellow">{t.invoices.issue.needQuote}</span>}
              <button onClick={() => setIssueOpen(true)} disabled={!activeQuote} className={btnFilled} style={{ opacity: activeQuote ? 1 : 0.5, cursor: activeQuote ? 'pointer' : 'not-allowed' }}>
                {t.invoices.issue.button}
              </button>
            </div>
          )}
        </div>
        {invoices.length === 0 ? (
          <div className="py-8 px-6 text-center text-g-text-2 text-sm">{t.invoices.orderNone}</div>
        ) : (
          <div>
            {invoices.map((inv, i) => {
              const isCredit = inv.type === 'credit_note';
              return (
                <Link key={inv._id} href={`/invoices/${inv._id}`} className="flex items-center py-3.5 px-6 gap-3 no-underline" style={{ borderTop: i > 0 ? '1px solid var(--google-border)' : 'none' }}>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-g-text">
                      {isCredit ? t.invoices.types.credit_note : t.invoices.types.invoice} {inv.invoiceNumber}
                      {isCredit && <span className="font-normal text-g-text-3"> → {inv.creditedInvoiceNumber}</span>}
                    </div>
                    <div className="text-xs text-g-text-3 mt-0.5">{format(new Date(inv.issuedDate), 'dd MMM yyyy')}</div>
                  </div>
                  <div className="font-semibold text-[15px] flex-shrink-0" style={{ color: isCredit ? 'var(--google-red)' : 'var(--google-text-primary)' }}>
                    {isCredit ? '– ' : ''}{formatCurrency((inv.totalTTC || 0) + (inv.stampDuty || 0), currency)}
                  </div>
                  {!isCredit && <InvoiceStatusBadge status={inv.status} label={t.invoices.statuses[inv.status]} />}
                </Link>
              );
            })}
          </div>
        )}
      </div>
      )}

      {tab === 'quotes' && (
      <div className={`${cardCls} !mb-0`}>
        <div className="py-4 px-6 border-b border-g-border flex items-center justify-between gap-3 flex-wrap">
          <h2 className="text-base font-medium text-g-text m-0">{td.quotes}</h2>
          {perms.create_quotes && (
            <div className="flex items-center gap-2">
              {!hasMenuItems && <span className="text-xs text-google-yellow">{td.addItemsFirst}</span>}
              <button onClick={() => setQuoteModalOpen(true)} disabled={!hasMenuItems} className={btnFilled} style={{ opacity: hasMenuItems ? 1 : 0.5, cursor: hasMenuItems ? 'pointer' : 'not-allowed' }}>
                {td.generateQuote}
              </button>
            </div>
          )}
        </div>
        {quotes.length === 0 ? (
          <div className="py-10 px-6 text-center text-g-text-2 text-sm">{td.noQuotes}</div>
        ) : (
          <div>
            {[...quotes].sort((a, b) => b.versionNumber - a.versionNumber).map((quote, i) => (
              <div key={quote._id} className="flex items-center py-4 px-6 gap-3" style={{ borderTop: i > 0 ? '1px solid var(--google-border)' : 'none' }}>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[15px] text-g-text">{td.version(quote.versionNumber)}</span>
                    {quote.isActive && <span className="bg-google-green-light text-google-green rounded-full py-0.5 px-2.5 text-[11px] font-semibold">{td.activeQuote}</span>}
                  </div>
                  <div className="text-xs text-g-text-2 mt-0.5">
                    {format(new Date(quote.createdAt), 'dd MMM yyyy')}
                    {quote.validUntil ? ` · ${td.validUntil(format(new Date(quote.validUntil), 'dd MMM yyyy'))}` : ''}
                  </div>
                </div>
                <div className="font-medium text-base text-g-text flex-shrink-0">{formatCurrency(quote.total ?? order.totalAmount, currency)}</div>
                <div className="flex gap-1 flex-shrink-0">
                  <Link href={`/quotes/${quote._id}`} className={iconBtn} title={td.viewQuote} aria-label={td.viewQuote}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z" /></svg>
                  </Link>
                  {perms.delete_quotes && (
                    <button onClick={() => setDeleteQuoteId(quote._id)} className={`${iconBtn} text-google-red`} title={td.deleteQuote}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" /></svg>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      )}
    </div>
  );
}

function FieldView({ label, value }) {
  return (
    <div>
      <div className="text-[11px] text-g-text-3 font-medium uppercase tracking-wide mb-0.5">{label}</div>
      <div className="text-sm text-g-text">{value}</div>
    </div>
  );
}

function MenuItemsReadView({ groups, currency, emptyLabel, orderId, canEdit, onPackingSaved, td }) {
  const [open, setOpen] = useState<{ gi: number; ii: number } | null>(null);
  const hasItems = groups.some(g => g.items?.some(i => i.name));
  if (!hasItems) return <p className="text-sm text-g-text-3 m-0">{emptyLabel}</p>;

  // Find the dish/items the modal is currently showing (if any), using the original indexes.
  const openItem = open ? groups[open.gi]?.items?.[open.ii] : null;
  const openPacking = (openItem?.packingItems || []).map(p => ({ _id: String(p._id), name: p.name, checked: !!p.checked }));

  return (
    <div className="flex flex-col gap-3">
      {groups.map((g, gi) => {
        const namedItems = (g.items || []).filter(i => i.name);
        if (!namedItems.length) return null;
        return (
          <div key={gi}>
            <div className="text-xs font-semibold text-google-blue mb-1">{g.label || `Group ${gi + 1}`} — ×{g.count}</div>
            {namedItems.map(item => {
              // Index of this item in the ORIGINAL (unfiltered) items array — needed for
              // the PATCH route to target the right line.
              const origII = g.items.indexOf(item);
              const packing = item.packingItems || [];
              const packedCount = packing.filter(p => p.checked).length;
              const packTotal = packing.length;
              return (
                <div key={origII}>
                  <div className="flex justify-between text-sm text-g-text py-0.5">
                    <span>· {item.name}</span>
                    <span className="text-g-text-2">{fmt(itemLineTotal(g.count, item), currency)}</span>
                  </div>
                  {(item.selectedOptions || []).map((o, oi) => (
                    <div key={oi} className="flex justify-between text-xs text-g-text-2 ps-4">
                      <span>+ {o.name}</span>
                      <span>{fmt(Number(o.price) || 0, currency)}</span>
                    </div>
                  ))}
                  {/* Pack lines: what is still included (items removed for this order are left out). */}
                  {item.isPack && (item.packItems || []).filter(p => !p.removed).map((p, pi) => (
                    <div key={`pk${pi}`} className="text-xs text-g-text-2 ps-4">– {p.name}</div>
                  ))}
                  {packTotal > 0 && (
                    <div className="ps-4 py-0.5">
                      <button
                        type="button"
                        onClick={() => setOpen({ gi, ii: origII })}
                        className="inline-flex items-center gap-1.5 text-[12px] bg-transparent border border-g-border rounded-full py-0.5 px-2.5 cursor-pointer"
                        style={{
                          color: packedCount === packTotal ? '#137333' : '#1a73e8',
                          borderColor: packedCount === packTotal ? '#a8dab5' : 'var(--google-border)',
                          background: packedCount === packTotal ? '#e6f4ea66' : undefined,
                        }}
                      >
                        📦 {td.packingSummary(packedCount, packTotal)}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
      {open && openItem && (
        <PackingChecklistModal
          open={true}
          onClose={() => { setOpen(null); onPackingSaved?.(); }}
          dishName={openItem.name}
          orderId={orderId}
          groupIndex={open.gi}
          itemIndex={open.ii}
          items={openPacking}
          onItemsChanged={() => { /* parent refetches on close */ }}
          canEdit={canEdit}
        />
      )}
    </div>
  );
}

function StaffReadView({ assignments, currency, emptyLabel, staffRolesMap = {} }) {
  const hasStaff = assignments.some(sa => sa.role);
  if (!hasStaff) return <p className="text-sm text-g-text-3 m-0">{emptyLabel}</p>;
  return (
    <div className="flex flex-col gap-1.5">
      {assignments.map((sa, i) => (
        <div key={i} className="flex justify-between text-sm text-g-text">
          <span>{staffRolesMap[sa.role] || sa.role} — {sa.count}× {sa.hours}h @ {fmt(sa.ratePerHour, currency)}/h</span>
          <span className="text-g-text-2">{fmt(Number(sa.count) * Number(sa.hours) * Number(sa.ratePerHour), currency)}</span>
        </div>
      ))}
    </div>
  );
}

function AddPaymentModal({ t, onClose, onSave, currency, maxAmount }) {
  const td = t.orderDetail;
  const dp = td.addPaymentDialog;
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({ amount: '', paymentDate: today, paymentMethod: 'cash', reference: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const inputCls = 'w-full py-2 px-3 border border-g-border rounded-lg text-sm outline-none text-g-text bg-g-surface box-border';
  const labelCls = 'text-xs font-medium text-g-text-2 block mb-1';

  const handleSubmit = async () => {
    setError('');
    if (!form.amount || Number(form.amount) <= 0) { setError(dp.amount + ' required'); return; }
    setSaving(true);
    const result = await onSave({ ...form, amount: Number(form.amount) });
    setSaving(false);
    if (result?.error) setError(result.error);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[300] p-4">
      <div className="bg-g-surface rounded-2xl w-full max-w-[480px] shadow-google-2">
        <div className="py-5 px-6 border-b border-g-border flex items-center justify-between">
          <h2 className="text-lg font-medium text-g-text m-0">{dp.title}</h2>
          <button onClick={onClose} className="border-none bg-none cursor-pointer text-g-text-2 p-1">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
          </button>
        </div>
        <div className="py-5 px-6 flex flex-col gap-3.5">
          <div className="grid grid-cols-2 gap-4">
            <div><label className={labelCls}>{dp.amount} ({currency})</label><input type="number" min="0.01" step="0.01" max={maxAmount} value={form.amount} onChange={e => set('amount', e.target.value)} className={inputCls} autoFocus /></div>
            <div><label className={labelCls}>{dp.date}</label><input type="date" value={form.paymentDate} onChange={e => set('paymentDate', e.target.value)} className={inputCls} /></div>
          </div>
          <div><label className={labelCls}>{dp.method}</label><select value={form.paymentMethod} onChange={e => set('paymentMethod', e.target.value)} className={`${inputCls} appearance-none`}>{Object.entries(dp.methods).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div><label className={labelCls}>{dp.reference}</label><input type="text" value={form.reference} onChange={e => set('reference', e.target.value)} className={inputCls} /></div>
          <div><label className={labelCls}>{dp.notes}</label><textarea value={form.notes} onChange={e => set('notes', e.target.value)} rows={2} className={`${inputCls} resize-y`} /></div>
          {error && <div className="text-google-red text-[13px]">{error}</div>}
        </div>
        <div className="py-4 px-6 border-t border-g-border flex justify-end gap-2">
          <button onClick={onClose} className={btnOutline}>{dp.cancel}</button>
          <button onClick={handleSubmit} disabled={saving} className={btnFilled} style={{ opacity: saving ? 0.7 : 1 }}>{saving ? dp.saving : dp.save}</button>
        </div>
      </div>
    </div>
  );
}

function GenerateQuoteModal({ t, order, itemsTotal, staffTotal, quotes, generating, onClose, onGenerate, currency }) {
  const tn = t.newQuote;
  const td = t.orderDetail;
  const prevActive = quotes.find(q => q.isActive);
  const [form, setForm] = useState({
    validUntil: prevActive?.validUntil ? prevActive.validUntil.slice(0, 10) : '',
    taxRate: prevActive?.taxRate ?? 0.2,
    serviceVatRate: prevActive?.travelVatRate ?? '',
    clientNotes: prevActive?.clientNotes ?? '',
    internalNotes: prevActive?.internalNotes ?? '',
  });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const discount = order.discountAmount || 0;
  const subtotal = itemsTotal + staffTotal - discount;
  const serviceRate = form.serviceVatRate === '' ? Number(form.taxRate) : Number(form.serviceVatRate);
  const { totalVAT: taxAmount } = totalsFromBreakdown(computeVatBreakdown([
    { totalHT: itemsTotal, vatRate: Number(form.taxRate) },
    { totalHT: staffTotal, vatRate: serviceRate },
  ], discount));
  const total = subtotal + taxAmount;
  const inputCls = 'w-full py-2 px-3 border border-g-border rounded-lg text-sm outline-none text-g-text bg-g-surface box-border';
  const labelCls = 'text-xs font-medium text-g-text-2 block mb-1';

  return (
    <div className="fixed inset-0 bg-black/50 flex items-start justify-center z-[300] py-5 px-4 overflow-y-auto">
      <div className="bg-g-surface rounded-2xl w-full max-w-[560px] shadow-google-2 mt-5">
        <div className="py-5 px-6 border-b border-g-border flex items-center justify-between">
          <h2 className="text-lg font-medium text-g-text m-0">{td.generateQuote}</h2>
          <button onClick={onClose} className="border-none bg-none cursor-pointer text-g-text-2 p-1">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
          </button>
        </div>
        <div className="py-5 px-6 max-h-[65vh] overflow-y-auto">
          <div className="flex flex-col gap-3.5">
            <div><label className={labelCls}>{tn.summary.validUntil}</label><input type="date" value={form.validUntil} onChange={e => set('validUntil', e.target.value)} className={inputCls} /></div>
            <div><label className={labelCls}>{tn.summary.taxRate}</label>
              <select value={form.taxRate} onChange={e => set('taxRate', e.target.value)} className={`${inputCls} appearance-none`}>
                <option value="0">{tn.summary.taxOptions.t0}</option>
                <option value="0.1">{tn.summary.taxOptions.t10}</option>
                <option value="0.2">{tn.summary.taxOptions.t20}</option>
                {![0, 0.1, 0.2].includes(Number(form.taxRate)) && <option value={form.taxRate}>{Math.round(Number(form.taxRate) * 1000) / 10} %</option>}
              </select>
            </div>
            <div><label className={labelCls}>{t.invoices.serviceVatRate}</label>
              <select value={form.serviceVatRate} onChange={e => set('serviceVatRate', e.target.value)} className={`${inputCls} appearance-none`}>
                <option value="">{t.invoices.sameRate}</option>
                <option value="0">{tn.summary.taxOptions.t0}</option>
                <option value="0.1">{tn.summary.taxOptions.t10}</option>
                <option value="0.2">{tn.summary.taxOptions.t20}</option>
              </select>
              <p className="text-[11px] text-g-text-3 mt-1 mb-0">{t.invoices.serviceVatRateHint}</p>
            </div>
            <div><label className={labelCls}>{tn.summary.clientNotes}</label><textarea value={form.clientNotes} onChange={e => set('clientNotes', e.target.value)} rows={2} placeholder={tn.summary.clientNotesPlaceholder} className={`${inputCls} resize-y`} /></div>
            <div><label className={labelCls}>{tn.summary.internalNotes}</label><textarea value={form.internalNotes} onChange={e => set('internalNotes', e.target.value)} rows={2} placeholder={tn.summary.internalNotesPlaceholder} className={`${inputCls} resize-y`} /></div>
          </div>
          <div className="bg-g-bg rounded-xl p-4 mt-4">
            {[
              [tn.summary.menuServices, itemsTotal],
              [tn.summary.staffLabel, staffTotal],
              discount > 0 ? [`- ${tn.summary.discount}`, -discount] : null,
              [tn.summary.subtotal, subtotal],
              [serviceRate === Number(form.taxRate) ? tn.summary.tax(Math.round(Number(form.taxRate) * 100)) : t.invoices.vatTotal, taxAmount],
            ].filter(Boolean).map(row => (
              <div key={row[0]} className="flex justify-between text-[13px] text-g-text-2 mb-1.5">
                <span>{row[0]}</span><span>{formatCurrency(row[1], currency)}</span>
              </div>
            ))}
            <div className="flex justify-between font-semibold text-base text-g-text border-t border-g-border pt-2 mt-1">
              <span>{tn.summary.total}</span><span>{formatCurrency(total, currency)}</span>
            </div>
          </div>
        </div>
        <div className="py-4 px-6 border-t border-g-border flex justify-end gap-2">
          <button onClick={onClose} className={btnOutline}>{tn.cancel}</button>
          <button onClick={() => onGenerate(form)} disabled={generating} className={btnFilled} style={{ opacity: generating ? 0.7 : 1 }}>
            {generating ? td.generatingQuote : td.generateQuote}
          </button>
        </div>
      </div>
    </div>
  );
}

function EditOrderForm({ form, setForm, eventTypeConfigs, isTableMode, tableCapacity, t }) {
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const inputCls = 'w-full py-2 px-3 border border-g-border rounded-lg text-sm outline-none text-g-text bg-g-surface box-border';
  const labelCls = 'text-xs font-medium text-g-text-2 block mb-1';
  const fieldCls = 'mb-3.5';

  return (
    <div className="grid grid-cols-2 gap-x-6">
      <div className={fieldCls}><label className={labelCls}>{t.orderDetail.fields.fullName}</label><input value={form.clientName} onChange={e => set('clientName', e.target.value)} className={inputCls} /></div>
      <div className={fieldCls}><label className={labelCls}>{t.orderDetail.fields.email}</label><input type="email" value={form.clientEmail} onChange={e => set('clientEmail', e.target.value)} className={inputCls} /></div>
      <div className={fieldCls}><label className={labelCls}>{t.orderDetail.fields.phone}</label><input type="tel" value={form.clientPhone} onChange={e => set('clientPhone', e.target.value)} className={inputCls} /></div>
      <div className={fieldCls}><label className={labelCls}>{t.orderDetail.fields.eventDate}</label><input type="date" value={form.eventDate} onChange={e => set('eventDate', e.target.value)} className={inputCls} /></div>
      <div className={fieldCls}><label className={labelCls}>{t.orderDetail.fields.eventType}</label>
        <select value={form.eventType} onChange={e => set('eventType', e.target.value)} className={`${inputCls} appearance-none`}>
          {eventTypeConfigs.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select>
      </div>
      <div className={fieldCls}>
        {isTableMode ? (
          <><label className={labelCls}>Number of tables</label><input type="number" min="1" value={form.tableCount} onChange={e => set('tableCount', e.target.value)} className={inputCls} /></>
        ) : (
          <><label className={labelCls}>Guest count</label><input type="number" min="1" value={form.guestCount} onChange={e => set('guestCount', e.target.value)} className={inputCls} /></>
        )}
      </div>
      <div className={fieldCls}><label className={labelCls}>{t.orderDetail.fields.startTime}</label><input type="time" value={form.startTime} onChange={e => set('startTime', e.target.value)} className={inputCls} /></div>
      <div className={`${fieldCls} col-span-2`}><label className={labelCls}>{t.orderDetail.fields.location}</label><input value={form.eventLocation} onChange={e => set('eventLocation', e.target.value)} className={inputCls} placeholder={t.orderDetail.fields.locationPlaceholder} /></div>
      <div className={`${fieldCls} col-span-2`}><label className={labelCls}>{t.orderDetail.fields.notes}</label><textarea value={form.notes} onChange={e => set('notes', e.target.value)} rows={3} className={`${inputCls} resize-y`} /></div>
      <div className={`${fieldCls} col-span-2`}><label className={labelCls}>{t.orderDetail.fields.externalNotes}</label><textarea value={form.externalNotes} onChange={e => set('externalNotes', e.target.value)} rows={3} className={`${inputCls} resize-y`} placeholder={t.orderDetail.fields.externalNotesPlaceholder} /></div>
    </div>
  );
}
