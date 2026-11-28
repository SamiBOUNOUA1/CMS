// @ts-nocheck
// OASIS UBL 2.1 (ISO/IEC 19845) XML export of business documents, so orders, quotes,
// invoices and credit notes can be imported by other platforms (ERP, procurement,
// accounting). Pure functions — no DB access; routes load the data and call these.
//
// Mapping:  Order → UBL Order · Quote → UBL Quotation · facture → UBL Invoice (380)
//           avoir → UBL CreditNote (381)
//
// UBL schemas are order-sensitive (xsd:sequence): elements below are emitted in the
// order the 2.1 XSDs require. Validate with the official XSDs after any change.
//
// Moroccan identifiers: ICE → PartyIdentification schemeID="ICE"; IF (tax id) →
// PartyTaxScheme/CompanyID; RC → PartyLegalEntity/CompanyID schemeID="RC";
// TP / CNSS / auto-entrepreneur id → further PartyIdentification entries.
import { computeVatBreakdown, totalsFromBreakdown, round2 } from '@/lib/vat';
import { linesFromQuote } from '@/lib/invoicing';
import { itemUnitPrice } from '@/lib/pricing';

const CUSTOMIZATION_ID = 'urn:catering-management:ubl-export:1.0';

const NS = {
  cac: 'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2',
  cbc: 'urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2',
};

// ── Tiny XML builder ─────────────────────────────────────────────────────────

export function escapeXml(v: unknown): string {
  return String(v ?? '')
    // Drop characters that are illegal in XML 1.0.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

type Node = string | null | undefined | false | Node[];

const flat = (children: Node[]): string =>
  children.flat(Infinity as 1).filter(c => c !== null && c !== undefined && c !== false && c !== '').join('');

/** Element with child elements; omitted when it has no children. */
function el(name: string, ...children: Node[]): string {
  const inner = flat(children);
  return inner ? `<${name}>${inner}</${name}>` : '';
}

/** Leaf element with text; omitted when the value is empty. */
function val(name: string, value: unknown, attrs: Record<string, unknown> = {}): string {
  if (value === null || value === undefined || value === '') return '';
  const a = Object.entries(attrs)
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => ` ${k}="${escapeXml(v)}"`)
    .join('');
  return `<${name}${a}>${escapeXml(value)}</${name}>`;
}

const amt = (name: string, n: number, currency: string) =>
  val(name, round2(Number(n) || 0).toFixed(2), { currencyID: currency });

const qty = (name: string, n: number, unitCode = 'C62') =>
  val(name, +(Number(n) || 0).toFixed(4), { unitCode });

const pct = (rate: number) => +((Number(rate) || 0) * 100).toFixed(2);

function day(d): string {
  if (!d) return '';
  const date = new Date(d);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

function time(t): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t || ''));
  return m ? `${m[1].padStart(2, '0')}:${m[2]}:00` : '';
}

function root(docName: string, body: Node[]): string {
  return '<?xml version="1.0" encoding="UTF-8"?>\n'
    + `<${docName} xmlns="urn:oasis:names:specification:ubl:schema:xsd:${docName}-2"`
    + ` xmlns:cac="${NS.cac}" xmlns:cbc="${NS.cbc}">`
    + flat(body)
    + `</${docName}>\n`;
}

// ── Currency ────────────────────────────────────────────────────────────────

const CURRENCY_SYMBOLS: Record<string, string> = {
  '€': 'EUR', EURO: 'EUR', EUROS: 'EUR',
  DH: 'MAD', DHS: 'MAD', MAD: 'MAD', 'د.م.': 'MAD', 'د.م': 'MAD', DIRHAM: 'MAD', DIRHAMS: 'MAD',
  $: 'USD', 'US$': 'USD', '£': 'GBP', 'CHF': 'CHF', FCFA: 'XOF', CFA: 'XOF', DA: 'DZD', DT: 'TND',
};

/** ISO 4217 code from a stored currency (CompanySettings stores a symbol, e.g. '€' or 'DH'). */
export function isoCurrency(c: unknown): string {
  const s = String(c || '').trim();
  const mapped = CURRENCY_SYMBOLS[s.toUpperCase()] || CURRENCY_SYMBOLS[s];
  if (mapped) return mapped;
  if (/^[A-Za-z]{3}$/.test(s)) return s.toUpperCase();
  return 'MAD';
}

// ── Parties ─────────────────────────────────────────────────────────────────

/**
 * Party from an invoice-style party snapshot ({name, legalName, legalForm, address,
 * phone, email, ice, identifiantFiscal, rcNumber, rcCourt, taxeProfessionnelle, cnss,
 * autoEntrepreneurId}). `structuredAddress` ({street, city, postalCode, country}) is
 * used instead of the free-text address when available.
 */
function party(p, structuredAddress?) {
  if (!p) return '';
  const a = structuredAddress;
  const address = a && (a.street || a.city)
    ? el('cac:PostalAddress',
        val('cbc:StreetName', a.street),
        val('cbc:CityName', a.city),
        val('cbc:PostalZone', a.postalCode),
        a.country ? el('cac:Country', val('cbc:IdentificationCode', String(a.country).toUpperCase())) : '')
    : p.address ? el('cac:PostalAddress', el('cac:AddressLine', val('cbc:Line', p.address))) : '';

  const ids = [
    ['ICE', p.ice], ['TP', p.taxeProfessionnelle], ['CNSS', p.cnss], ['AE', p.autoEntrepreneurId],
  ].filter(([, v]) => v).map(([scheme, v]) => el('cac:PartyIdentification', val('cbc:ID', v, { schemeID: scheme })));

  const legalName = p.legalName || p.name;
  return el('cac:Party',
    ids,
    el('cac:PartyName', val('cbc:Name', p.name || p.legalName)),
    address,
    p.identifiantFiscal
      ? el('cac:PartyTaxScheme',
          val('cbc:RegistrationName', legalName),
          val('cbc:CompanyID', p.identifiantFiscal, { schemeID: 'IF' }),
          el('cac:TaxScheme', val('cbc:ID', 'VAT')))
      : '',
    legalName
      ? el('cac:PartyLegalEntity',
          val('cbc:RegistrationName', legalName),
          val('cbc:CompanyID', p.rcNumber, { schemeID: 'RC', schemeName: p.rcCourt }),
          val('cbc:CompanyLegalForm', [p.legalForm, p.shareCapital ? `capital ${p.shareCapital}` : ''].filter(Boolean).join(', ')))
      : '',
    (p.phone || p.email)
      ? el('cac:Contact', val('cbc:Telephone', p.phone), val('cbc:ElectronicMail', p.email))
      : '',
  );
}

/** Buyer snapshot for orders/quotes from the Client matched by phone, else the order's contact fields. */
export function buyerFromOrder(order, client?) {
  const a = client?.billingAddress || {};
  const company = client?.clientKind === 'company';
  return {
    party: {
      name: client?.name || order.clientName || '',
      legalName: company ? (client?.legalName || client?.name || '') : '',
      address: [a.street, [a.postalCode, a.city].filter(Boolean).join(' ')].filter(Boolean).join(', '),
      phone: order.clientPhone || client?.phone || '',
      email: order.clientEmail || client?.email || '',
      ice: company ? String(client?.ice || '').replace(/\s/g, '') : '',
    },
    address: a.street || a.city ? a : null,
  };
}

// ── Tax & totals ────────────────────────────────────────────────────────────

/** UNCL5305 tax category: S standard, Z zero-rated, E exempt (auto-entrepreneur), O outside scope. */
function taxCategory(tag: string, rate: number, exempt: boolean, code?: string) {
  const id = code || (exempt ? 'E' : rate > 0 ? 'S' : 'Z');
  return el(tag,
    val('cbc:ID', id),
    val('cbc:Percent', pct(rate)),
    id === 'E' ? val('cbc:TaxExemptionReason', "TVA non applicable — régime de l'auto-entrepreneur") : '',
    id === 'O' ? val('cbc:TaxExemptionReason', 'Droit de timbre — hors champ TVA') : '',
    el('cac:TaxScheme', val('cbc:ID', 'VAT')));
}

/**
 * Totals of a document from its HT lines. When the stored snapshot already has a
 * breakdown (invoices), it is used as-is instead of recomputing.
 */
function computeTotals({ lines, discountHT = 0, stampDuty = 0, prepaid = 0, vatBreakdown = null }) {
  const breakdown = vatBreakdown && vatBreakdown.length ? vatBreakdown : computeVatBreakdown(lines, discountHT);
  const { totalHT, totalVAT, totalTTC } = totalsFromBreakdown(breakdown);
  const lineExtension = round2(lines.reduce((s, l) => s + (Number(l.totalHT) || 0), 0));
  // Discount share per rate = lines at that rate − taxable base at that rate.
  const allowances = breakdown
    .map(b => ({
      rate: b.rate,
      amount: round2(lines.filter(l => (Number(l.vatRate) || 0) === b.rate).reduce((s, l) => s + (Number(l.totalHT) || 0), 0) - b.base),
    }))
    .filter(a => a.amount > 0.004);
  const stamp = round2(stampDuty || 0);
  const inclusive = round2(totalTTC + stamp);
  return {
    breakdown, totalVAT, allowances, stamp, lineExtension,
    allowanceTotal: round2(allowances.reduce((s, a) => s + a.amount, 0)),
    taxExclusive: round2(totalHT + stamp),
    inclusive,
    prepaid: round2(prepaid || 0),
    payable: round2(Math.max(0, inclusive - (prepaid || 0))),
  };
}

function allowanceCharges(t, currency: string, exempt: boolean) {
  return [
    ...t.allowances.map(a => el('cac:AllowanceCharge',
      val('cbc:ChargeIndicator', 'false'),
      val('cbc:AllowanceChargeReason', 'Remise'),
      amt('cbc:Amount', a.amount, currency),
      taxCategory('cac:TaxCategory', a.rate, exempt))),
    t.stamp > 0
      ? el('cac:AllowanceCharge',
          val('cbc:ChargeIndicator', 'true'),
          val('cbc:AllowanceChargeReason', 'Droit de timbre'),
          amt('cbc:Amount', t.stamp, currency),
          taxCategory('cac:TaxCategory', 0, false, 'O'))
      : '',
  ];
}

function taxTotal(t, currency: string, exempt: boolean) {
  return el('cac:TaxTotal',
    amt('cbc:TaxAmount', t.totalVAT, currency),
    t.breakdown.map(b => el('cac:TaxSubtotal',
      amt('cbc:TaxableAmount', b.base, currency),
      amt('cbc:TaxAmount', b.amount, currency),
      taxCategory('cac:TaxCategory', b.rate, exempt))),
    t.stamp > 0
      ? el('cac:TaxSubtotal',
          amt('cbc:TaxableAmount', t.stamp, currency),
          amt('cbc:TaxAmount', 0, currency),
          taxCategory('cac:TaxCategory', 0, false, 'O'))
      : '');
}

function monetaryTotal(tag: string, t, currency: string) {
  return el(tag,
    amt('cbc:LineExtensionAmount', t.lineExtension, currency),
    amt('cbc:TaxExclusiveAmount', t.taxExclusive, currency),
    amt('cbc:TaxInclusiveAmount', t.inclusive, currency),
    t.allowanceTotal > 0 ? amt('cbc:AllowanceTotalAmount', t.allowanceTotal, currency) : '',
    t.stamp > 0 ? amt('cbc:ChargeTotalAmount', t.stamp, currency) : '',
    t.prepaid > 0 ? amt('cbc:PrepaidAmount', t.prepaid, currency) : '',
    amt('cbc:PayableAmount', t.payable, currency));
}

/** cac:Item for a line. */
function item(l, exempt: boolean) {
  return el('cac:Item',
    val('cbc:Description', l.detail),
    val('cbc:Name', l.label || '—'),
    taxCategory('cac:ClassifiedTaxCategory', Number(l.vatRate) || 0, exempt));
}

/** Staff lines are counted in hours; everything else in units. */
const unitOf = (l) => (l.unitCode ? l.unitCode : /^Personnel/.test(l.label || '') ? 'HUR' : 'C62');

/** cac:LineItem used by Order and Quotation lines. */
function lineItem(l, i: number, currency: string, exempt: boolean) {
  return el('cac:LineItem',
    val('cbc:ID', i + 1),
    qty('cbc:Quantity', l.quantity, unitOf(l)),
    amt('cbc:LineExtensionAmount', l.totalHT, currency),
    el('cac:Price', amt('cbc:PriceAmount', l.unitPriceHT, currency)),
    item(l, exempt));
}

/** Event date / time / venue as a delivery. */
function eventDelivery(order, { actual = false } = {}) {
  if (!order) return '';
  const date = day(order.eventDate);
  if (!date && !order.eventLocation) return '';
  return el('cac:Delivery',
    actual ? val('cbc:ActualDeliveryDate', date) : '',
    order.eventLocation ? el('cac:DeliveryLocation', val('cbc:Description', order.eventLocation)) : '',
    !actual && date
      ? el('cac:RequestedDeliveryPeriod', val('cbc:StartDate', date), val('cbc:StartTime', time(order.startTime)))
      : '');
}

function eventNotes(order) {
  if (!order) return [];
  return [
    order.eventType ? `Type d'événement : ${order.eventType}` : '',
    order.guestCount ? `Invités : ${order.guestCount}` : '',
    order.tableCount ? `Tables : ${order.tableCount}` : '',
  ].filter(Boolean).map(n => val('cbc:Note', n));
}

/** UNCL4461 payment means codes. */
const PAYMENT_MEANS = { cash: '10', check: '20', transfer: '30', card: '48', other: 'ZZZ' };

// ── Invoice / credit note ───────────────────────────────────────────────────

/** UBL Invoice (380) or CreditNote (381) from an issued Invoice snapshot. */
export function invoiceToUbl(inv, order?) {
  const isCredit = inv.type === 'credit_note';
  const currency = isoCurrency(inv.currency);
  const exempt = inv.seller?.vatRegime === 'auto_entrepreneur';
  const lines = inv.lines || [];
  const t = computeTotals({
    lines,
    discountHT: inv.discountHT,
    stampDuty: inv.stampDuty,
    prepaid: isCredit ? 0 : inv.amountPaid,
    vatBreakdown: inv.vatBreakdown,
  });

  const notes = [
    isCredit && inv.creditReason ? val('cbc:Note', inv.creditReason) : '',
    inv.amountInWords ? val('cbc:Note', `Arrêté à la somme de : ${inv.amountInWords}`) : '',
    ...(inv.legalMentions || []).map(m => val('cbc:Note', m)),
  ];

  const paymentMeans = !isCredit && inv.paymentMethod
    ? el('cac:PaymentMeans',
        val('cbc:PaymentMeansCode', PAYMENT_MEANS[inv.paymentMethod] || 'ZZZ'),
        val('cbc:PaymentDueDate', day(inv.dueDate)),
        inv.seller?.rib
          ? el('cac:PayeeFinancialAccount',
              val('cbc:ID', String(inv.seller.rib).replace(/\s/g, ''), { schemeID: 'RIB' }),
              inv.seller.bankName ? el('cac:FinancialInstitutionBranch', val('cbc:Name', inv.seller.bankName)) : '')
          : '')
    : '';
  const paymentTerms = !isCredit && (inv.paymentTerms || inv.latePenaltyText)
    ? el('cac:PaymentTerms', val('cbc:Note', [inv.paymentTerms, inv.latePenaltyText].filter(Boolean).join(' — ')))
    : '';

  const delivery = inv.serviceDate || order?.eventLocation
    ? eventDelivery({ eventDate: inv.serviceDate || order?.eventDate, eventLocation: order?.eventLocation }, { actual: true })
    : '';

  const docLines = lines.map((l, i) => el(isCredit ? 'cac:CreditNoteLine' : 'cac:InvoiceLine',
    val('cbc:ID', i + 1),
    qty(isCredit ? 'cbc:CreditedQuantity' : 'cbc:InvoicedQuantity', l.quantity, unitOf(l)),
    amt('cbc:LineExtensionAmount', l.totalHT, currency),
    item(l, exempt),
    el('cac:Price', amt('cbc:PriceAmount', l.unitPriceHT, currency))));

  const parties = [
    el('cac:AccountingSupplierParty', party(inv.seller)),
    el('cac:AccountingCustomerParty', party(inv.buyer)),
  ];

  if (isCredit) {
    return root('CreditNote', [
      val('cbc:UBLVersionID', '2.1'),
      val('cbc:CustomizationID', CUSTOMIZATION_ID),
      val('cbc:ID', inv.invoiceNumber),
      val('cbc:IssueDate', day(inv.issuedDate)),
      val('cbc:CreditNoteTypeCode', '381'),
      notes,
      val('cbc:DocumentCurrencyCode', currency),
      inv.creditedInvoiceNumber
        ? el('cac:BillingReference', el('cac:InvoiceDocumentReference', val('cbc:ID', inv.creditedInvoiceNumber)))
        : '',
      parties,
      delivery,
      allowanceCharges(t, currency, exempt),
      taxTotal(t, currency, exempt),
      monetaryTotal('cac:LegalMonetaryTotal', t, currency),
      docLines,
    ]);
  }

  return root('Invoice', [
    val('cbc:UBLVersionID', '2.1'),
    val('cbc:CustomizationID', CUSTOMIZATION_ID),
    val('cbc:ID', inv.invoiceNumber),
    val('cbc:IssueDate', day(inv.issuedDate)),
    val('cbc:DueDate', day(inv.dueDate)),
    val('cbc:InvoiceTypeCode', '380'),
    notes,
    val('cbc:DocumentCurrencyCode', currency),
    parties,
    delivery,
    paymentMeans,
    paymentTerms,
    allowanceCharges(t, currency, exempt),
    taxTotal(t, currency, exempt),
    monetaryTotal('cac:LegalMonetaryTotal', t, currency),
    docLines,
  ]);
}

// ── Quote ───────────────────────────────────────────────────────────────────

/**
 * UBL Quotation from a quote snapshot. `seller` is sellerFromCompany(company);
 * `buyer` comes from buyerFromOrder(order, client).
 */
export function quoteToUbl(quote, { order, company, seller, buyer }) {
  const currency = isoCurrency(company?.currency);
  const exempt = company?.vatRegime === 'auto_entrepreneur';
  const lines = linesFromQuote(quote, exempt);
  const t = computeTotals({ lines, discountHT: quote.discountAmount });

  return root('Quotation', [
    val('cbc:UBLVersionID', '2.1'),
    val('cbc:CustomizationID', CUSTOMIZATION_ID),
    val('cbc:ID', `${quote._id}`),
    val('cbc:IssueDate', day(quote.createdAt) || day(new Date())),
    val('cbc:Note', `Devis version ${quote.versionNumber || 1}`),
    eventNotes(order),
    quote.clientNotes ? val('cbc:Note', quote.clientNotes) : '',
    val('cbc:PricingCurrencyCode', currency),
    quote.validUntil ? el('cac:ValidityPeriod', val('cbc:EndDate', day(quote.validUntil))) : '',
    el('cac:SellerSupplierParty', party(seller, company?.address)),
    el('cac:BuyerCustomerParty', party(buyer.party, buyer.address)),
    eventDelivery(order),
    allowanceCharges(t, currency, exempt),
    taxTotal(t, currency, exempt),
    monetaryTotal('cac:QuotedMonetaryTotal', t, currency),
    lines.map((l, i) => el('cac:QuotationLine', lineItem(l, i, currency, exempt))),
  ]);
}

// ── Order ───────────────────────────────────────────────────────────────────

/**
 * Builds a quote-shaped draft from the order's working state, with the same pricing
 * rules as POST /api/quotes, so linesFromQuote can be reused.
 */
export function orderAsQuoteDraft(order, { taxRate = 0.2, serviceVatRate = null } = {}) {
  return {
    taxRate,
    travelVatRate: serviceVatRate,
    travelFee: order.travelPrice || 0,
    travelRegion: order.travelRegion || '',
    discountAmount: order.discountAmount || 0,
    lineItems: (order.lineGroups || []).flatMap(g =>
      (g.items || []).map(it => ({
        name: it.name || '',
        groupLabel: g.label || '',
        quantity: Number(g.count) || 1,
        unitPrice: round2(itemUnitPrice(it)),
        lineTotal: round2((Number(g.count) || 1) * itemUnitPrice(it)),
        subItems: (it.subItems || []).map(s => ({ name: s.name })),
        selectedOptions: (it.selectedOptions || []).map(o => ({ name: o.name, price: Number(o.price) || 0 })),
        vatRate: null,
      }))),
    staffAssignments: (order.staffAssignments || []).map(sa => ({
      role: sa.role,
      count: Number(sa.count) || 1,
      hours: Number(sa.hours) || 0,
      ratePerHour: Number(sa.ratePerHour) || 0,
      lineTotal: round2((Number(sa.count) || 1) * (Number(sa.hours) || 0) * (Number(sa.ratePerHour) || 0)),
      vatRate: serviceVatRate,
    })),
  };
}

/**
 * UBL Order from the order's working state. VAT rates come from the active quote
 * when there is one, else the company default.
 */
export function orderToUbl(order, { company, seller, buyer, activeQuote }) {
  const currency = isoCurrency(company?.currency);
  const exempt = company?.vatRegime === 'auto_entrepreneur';
  const taxRate = activeQuote?.taxRate ?? (exempt ? 0 : (company?.defaultVatRate ?? 0.2));
  const draft = orderAsQuoteDraft(order, { taxRate, serviceVatRate: activeQuote?.travelVatRate ?? null });
  const lines = linesFromQuote(draft, exempt);
  const t = computeTotals({ lines, discountHT: draft.discountAmount });

  return root('Order', [
    val('cbc:UBLVersionID', '2.1'),
    val('cbc:CustomizationID', CUSTOMIZATION_ID),
    val('cbc:ID', `${order._id}`),
    val('cbc:IssueDate', day(order.createdAt) || day(new Date())),
    eventNotes(order),
    order.externalNotes ? val('cbc:Note', order.externalNotes) : '',
    val('cbc:DocumentCurrencyCode', currency),
    activeQuote ? el('cac:QuotationDocumentReference', val('cbc:ID', `${activeQuote._id}`)) : '',
    el('cac:BuyerCustomerParty', party(buyer.party, buyer.address)),
    el('cac:SellerSupplierParty', party(seller, company?.address)),
    eventDelivery(order),
    allowanceCharges(t, currency, exempt),
    taxTotal(t, currency, exempt),
    monetaryTotal('cac:AnticipatedMonetaryTotal', t, currency),
    lines.length
      ? lines.map((l, i) => el('cac:OrderLine', lineItem(l, i, currency, exempt)))
      // UBL requires at least one OrderLine.
      : el('cac:OrderLine', lineItem({ label: '—', quantity: 0, unitPriceHT: 0, totalHT: 0, vatRate: taxRate }, 0, currency, exempt)),
  ]);
}

/** Safe ASCII file name for Content-Disposition. */
export function xmlFileName(base: string): string {
  return `${String(base).normalize('NFKD').replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || 'document'}.xml`;
}
