// CGT discount calculator — AU accounting firms.
//
// Reflects Treasury Laws Amendment (Tax Reform No 1) Act 2026 (Act No. 49 of
// 2026, passed 25 June 2026, royal assent 26 June 2026; Schedule 1) and the
// Income Tax Rates Amendment (Tax Reform No 1) Act 2026. Core mechanics passed
// unchanged from the introduced bill:
//   - CGT discount replaced by cost-base indexation from 1 July 2027
//   - 30% minimum tax (new Div 119) on the post-1 July 2027 gain for
//     individuals, trusts and partnerships
//   - Pre-1985 assets caught for disposals on or after 1 July 2027 — for ALL
//     entities including companies (EM Table 1.2, row 2; s 112-175)
//   - Complying super funds (incl. SMSFs) and companies keep the existing
//     discount regime for post-1985 assets
//
// Also reflects the Treasury Laws Amendment (Tax Reform No. 3) Bill 2026 and
// the Income Tax Rates Amendment (Minimum Tax on Discretionary Trusts) Bill
// 2026, passed by Parliament on 26 November 2026 (royal assent unconfirmed):
//   - 30% minimum tax on discretionary trusts for income years from 1 July
//     2028 (Sch 1; ITAA36 s 101AA–101AH), with a non-refundable offset for
//     individual beneficiaries (s 101AG)
//   - Gains an individual makes through a testamentary trust, deceased estate
//     or SDT exempt from Div 119 from 1 July 2027 (Sch 4; s 119-20)
//   - "New residential dwelling" defined in s 960-590 (Sch 5), replacing the
//     s 26-160(4) instrument that was never made
//
// SPLIT MECHANISM (the key 2026-budget→legislation change). For an asset held
// across 1 July 2027, the Act does NOT pro-rata the gain by days. Instead an
// individual/trust is DEEMED to dispose of and reacquire the asset at its
// MARKET VALUE on 1 July 2027 (Sch 1 item 13, Subdiv 112-E, ss 112-155/165):
//   - Pre leg  (notional gain, deferred): MV@1Jul27 − cost base, OLD law, 50%
//     discount, no indexation. Not taxed in 2026/27 — assessed when realised.
//   - Post leg: proceeds − indexed(MV@1Jul27), NEW law, indexed cost base
//     (Div 960-M), subject to the 30% minimum tax.
// Default valuation = market value at 1 July 2027. The taxpayer may instead
// elect a ministerial apportionment method — see ASSUMPTIONS below.
//
// Right column renders one or two scenario cards depending on the entered
// dates and entity type:
//   - "Sell by 30 Jun 2027" — FLAT RATE DISCOUNT (card-pre)
//   - "Sell on [disposal date]" — MARKET-VALUE SPLIT / INDEXATION (card-post)

(function () {
  'use strict';

  const form = document.getElementById('cgt-calc-form');
  if (!form) return;

  // --- ASSUMPTIONS — levers to revisit --------------------------------------
  //
  // Tax Reform No 1 is law and the No 3 bills have passed Parliament; these
  // are the simplifications to revisit as instruments and CPI data arrive.
  // Engine structure below is built so only this block (and the inflation
  // input) needs touching.
  //
  //   1. SPLIT_METHOD — 'market-value' is the Act's default (deemed disposal
  //      at MV@1Jul27). The alternative apportionment method (EM 1.110) exists
  //      only as Treasury's August 2026 draft determination, which hasn't been
  //      made, so it is not modelled. Once made, add it as a second method
  //      here and a toggle on the form.
  //   2. Indexation — s 960-275 indexes each cost by CPI (All Groups, weighted
  //      average of the eight capitals) for the quarter of the CGT event over
  //      CPI for the quarter the cost was incurred, rounded to 3 dp; a factor
  //      of 1 or less means no indexation. No published CPI covers post-1 July
  //      2027 yet, so we project a single editable inflation rate (RBA 2.5%
  //      target default) and compound it over whole quarters. The deemed
  //      1 July 2027 reacquisition indexes from the September 2027 quarter.
  //      The whole cost base indexes from acquisition: later costs (capital
  //      improvements) really index from their own quarter, so a large later
  //      improvement overstates indexation slightly.
  //   3. Third element — non-capital ownership costs count in the gain but are
  //      never indexed (s 110-36(1A)). Only asked for where the original cost
  //      base indexes (acquired on or after 1 July 2027); straddle and
  //      pre-1985 post legs index the 1 July 2027 market value instead, and
  //      post-1 July 2027 costs on those assets aren't modelled.
  //   4. Trust type — a discretionary trust pays the trust minimum tax on net
  //      income (net capital gain included) for income years from 1 July 2028;
  //      we key it off the disposal date. EM 1.100 leaves its interaction with
  //      CGT to future legislation, so we apply ONE 30% floor to every taxable
  //      component rather than stacking trustee tax on Div 119. Company
  //      beneficiaries (no s 101AG offset) aren't modelled. Testamentary
  //      trusts, estates and SDTs get no floor from 1 July 2027 (s 119-20,
  //      s 101AD), assuming the asset came from the deceased estate and passes
  //      the integrity rules. Fixed trusts follow the individual rules.
  //   5. Rates by income year — the $18,201–$45,000 bracket is 16% to 2025-26,
  //      15% in 2026-27 and 14% from 2027-28. Each card resolves the rate for
  //      its own disposal date; a straddle's deferred pre leg is assessed in
  //      the year of the actual disposal, so it takes that year's rate.
  //   6. Pre-1985 companies and SMSFs — deemed sold and reacquired at MV on
  //      1 July 2027 (s 112-175; EM 1.197–1.198), post gain taxed under the
  //      entity's existing rules: a company at its rate with no discount, an
  //      SMSF with the 33.33% discount (the deemed reacquisition is ignored
  //      for the 12-month test). No indexation, no 30% minimum.
  //   7. Residential elections (modelled via the Asset type input). New
  //      residential dwellings (s 115-102) and full-60% affordable housing
  //      (s 115-125(6)) KEEP the discount by default — no 1 Jul 27 deemed
  //      split, no 30% min tax (carve-outs in the deemed-disposal provision
  //      (1)(e) and s 119-5(2)(b)-(c)) — with an irrevocable elect-out into
  //      indexation (s 103-25 timing; individuals or trustees, not
  //      companies/super). Whether a dwelling is "new" is the s 960-590 test,
  //      applied per owner; it's shown as a hint and taken on the user's word.
  //      A discretionary trust's retained-discount gain still takes the trust
  //      minimum tax. Affordable housing assumes full-period affordable use
  //      (flat 60%, which an individual beneficiary still gets through a trust,
  //      EM 4.63); the day-based proration of the uplift is not modelled.
  const SPLIT_METHOD = 'market-value';

  // Retained-discount rates by asset type (indexable entities only).
  const ASSET_DISCOUNT = { 'new-dwelling': 0.50, 'affordable': 0.60 };

  // --- Constants ------------------------------------------------------------

  const CUTOFF         = new Date('2027-07-01');
  const PRE_CGT        = new Date('1985-09-20');
  const FY2026_27      = new Date('2026-07-01');
  const TRUST_MIN_FROM = new Date('2028-07-01');
  // The straddle's "Sell by 30 Jun 2027" card is a 2026-27 disposal.
  const LAST_DISCOUNT_DAY = new Date('2027-06-30');
  const MIN_TAX = 0.30;

  const CLIENT_DISCOUNT = {
    individual: 0.50,
    trust:      0.50,
    smsf:       1 / 3,
    company:    0,
  };

  const INDEXABLE = { individual: true, trust: true, smsf: false, company: false };

  // 'low' is the $18,201–$45,000 bracket, whose rate depends on the income
  // year (see lowRateFor); every other option is a flat rate.
  const RATE_OPTIONS = {
    individual: [
      { value: 'low', label: 'Under $45,000' },
      { value: 0.30, label: '$45,001 – $135,000', selected: true },
      { value: 0.37, label: '$135,001 – $190,000' },
      { value: 0.45, label: 'Over $190,000' },
    ],
    trust: [
      { value: 'low', label: 'Under $45,000' },
      { value: 0.30, label: '$45,001 – $135,000', selected: true },
      { value: 0.37, label: '$135,001 – $190,000' },
      { value: 0.45, label: 'Over $190,000' },
    ],
    company: [
      { value: 0.25, label: 'Base rate entity', selected: true },
      { value: 0.30, label: 'Other companies' },
    ],
    smsf: [
      { value: 0.15, label: 'Accumulation', selected: true },
      { value: 0.00, label: 'Pension' },
    ],
  };

  const RATE_LABEL = {
    individual: 'Income details',
    trust:      'Beneficiary income bracket',
    company:    'Company tax rate',
    smsf:       'SMSF phase',
  };

  const lowRateFor = (date) => (date < FY2026_27 ? 0.16 : date < CUTOFF ? 0.15 : 0.14);
  const resolveRate = (raw, date) => (raw === 'low' ? lowRateFor(date) : (parseFloat(raw) || 0));

  // Pill and footnote copy shared across branches.
  const PRE1985_NOTE  = 'Pre-1985 asset caught from 1 July 2027 — taxed on the post-2027 gain (market-value basis)';
  const BAND_NOTE_PRE1985 = 'Market value is outside the cost base–proceeds range, so treat the split as indicative.';
  const AFFORDABLE_NOTE = 'Assumes affordable housing for the full ownership period — the 60% discount prorates by days of affordable use.';
  const ESTATE_NOTE = 'Assumes the asset came from the deceased estate and passes the integrity rules (an SDT needs no estate-asset test), so no 30% minimum tax applies.';
  const TRUST_MIN_NOTE = 'From 1 July 2028 the trustee pays a 30% minimum tax and an individual beneficiary gets a non-refundable offset for it, so the gain bears at least 30%. A beneficiary with enough tax on other income to use the whole offset pays less. Company beneficiaries get no offset (not modelled).';

  // --- Element refs ---------------------------------------------------------

  const $ = (id) => document.getElementById(id);

  const clientSel        = $('client-type');
  const trustSel         = $('trust-type');
  const assetSel         = $('asset-type');
  const electCheck       = $('elect-indexation');
  const acqDateInput     = $('acq-date');
  const disposalInput    = $('disposal-date');
  const costBaseInput    = $('cost-base');
  const thirdInput       = $('third-element');
  const proceedsInput    = $('proceeds');
  const marketValueInput = $('market-value');
  const taxRateSel       = $('tax-rate');
  const taxRateLabel     = $('tax-rate-label');
  const inflationInput   = $('inflation');

  const refs = {
    pill:            $('result-pill'),
    inflationField:  $('inflation-field'),
    mvField:         $('mv-field'),
    thirdField:      $('third-field'),
    trustField:      $('trust-field'),
    assetField:      $('asset-field'),
    assetHint:       $('asset-hint'),
    electField:      $('elect-field'),
    cardPre:         $('card-pre'),
    cardPost:        $('card-post'),
    pTitle:          $('card-pre-title'),
    pSub:            $('card-pre-sub'),
    pGain:           $('cmp-p-gain'),
    pRowDiscount:    $('cmp-p-row-discount'),
    pDiscountLabel:  $('cmp-p-discount-label'),
    pDiscount:       $('cmp-p-discount'),
    pTaxable:        $('cmp-p-taxable'),
    pRate:           $('cmp-p-rate'),
    pTax:            $('cmp-p-tax'),
    pFootnote:       $('cmp-p-footnote'),
    nTitle:          $('card-post-title'),
    nSub:            $('card-post-sub'),
    nGain:           $('cmp-n-gain'),
    nRowDiscount:    $('cmp-n-row-discount'),
    nDiscountLabel:  $('cmp-n-discount-label'),
    nDiscount:       $('cmp-n-discount'),
    nDiscountDetail: $('cmp-n-discount-detail'),
    nRowIndexation:  $('cmp-n-row-indexation'),
    nIndexationLabel:$('cmp-n-indexation-label'),
    nIndexation:     $('cmp-n-indexation'),
    nIndexationDetail: $('cmp-n-indexation-detail'),
    nTaxable:        $('cmp-n-taxable'),
    nRate:           $('cmp-n-rate'),
    nTax:            $('cmp-n-tax'),
    nFootnote:       $('cmp-n-footnote'),
    workingBody:     $('working-body'),
  };

  // --- Formatters -----------------------------------------------------------

  const moneyFmt = new Intl.NumberFormat('en-AU', {
    style: 'currency', currency: 'AUD', maximumFractionDigits: 0,
  });
  const fmtMoney = (n) => moneyFmt.format(Math.round(n));
  const fmtMoneyNeg = (n) => {
    if (n <= 0) return fmtMoney(n);
    return `(${fmtMoney(n)})`;
  };
  const fmtPct = (n) => new Intl.NumberFormat('en-AU', {
    style: 'percent', minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(n);

  const parseMoney = (raw) => {
    if (!raw) return 0;
    const n = parseFloat(String(raw).replace(/[^0-9.\-]/g, ''));
    return Number.isFinite(n) ? n : 0;
  };

  const daysBetween = (acqISO, dispISO) => {
    const a = new Date(acqISO), d = new Date(dispISO);
    if (Number.isNaN(a.getTime()) || Number.isNaN(d.getTime())) return null;
    return Math.floor((d - a) / 86_400_000);
  };

  // Intl en-AU short renders June/July/Sept as 4-letter forms; en-GB renders
  // Sept the same way. Manual table keeps card titles uniformly 3-letter
  // (matches the hardcoded "30 Jun 2027" in the straddle pre-card).
  const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const fmtDate = (d) =>
    `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;

  // --- Indexation (s 960-275) -----------------------------------------------

  // CPI quarters end Mar/Jun/Sep/Dec. Date inputs parse as UTC midnight, so
  // read them in UTC: a local read west of Greenwich puts the 1st of a
  // quarter's first month back in the previous quarter.
  const quarterIndex = (d) => d.getUTCFullYear() * 4 + Math.floor(d.getUTCMonth() / 3);

  // Factor = projected CPI(event quarter) ÷ CPI(quarter incurred), rounded to
  // 3 dp. A rounded factor of 1 or less means no indexation.
  const indexation = (incurred, event, inflation) => {
    const quarters = Math.max(0, quarterIndex(event) - quarterIndex(incurred));
    const rounded  = Math.round(Math.pow(1 + inflation, quarters / 4) * 1000) / 1000;
    return { quarters, factor: rounded > 1 ? rounded : 1, indexed: rounded > 1 };
  };

  // --- Dynamic UI -----------------------------------------------------------

  const renderRateOptions = (clientType) => {
    const opts = RATE_OPTIONS[clientType] || RATE_OPTIONS.individual;
    taxRateSel.innerHTML = opts.map((o) =>
      `<option value="${o.value}"${o.selected ? ' selected' : ''}>${o.label}</option>`
    ).join('');
    taxRateLabel.textContent = RATE_LABEL[clientType] || 'Income details';
  };

  // --- Scenario computers ---------------------------------------------------

  const scenarioDiscount = (proceeds, costBase, days, client, rate) => {
    const gross = proceeds - costBase;
    const heldOverYear = days > 365;
    const baseDiscount = CLIENT_DISCOUNT[client] ?? 0;
    const discount = (gross > 0 && heldOverYear) ? baseDiscount : 0;
    const discountAmount = Math.max(0, gross) * discount;
    const taxable = Math.max(0, gross) - discountAmount;
    return {
      kind: 'discount',
      gross, discount, discountAmount, taxable,
      tax: taxable * rate,
      heldOverYear,
    };
  };

  // Acquired on or after 1 July 2027: the original cost base indexes from
  // the acquisition quarter, less the third element, which is never indexed
  // (s 110-36(1A)).
  const scenarioIndexed = (proceeds, costBase, third, days, acqDate, dispDate, effectiveRate, inflation) => {
    const ix = indexation(acqDate, dispDate, inflation);
    const indexedBase = (costBase - third) * ix.factor + third;
    const indexedAdjustment = indexedBase - costBase;
    const gross  = proceeds - costBase;
    const heldOverYear = days > 365;
    const taxable = heldOverYear ? Math.max(0, proceeds - indexedBase) : Math.max(0, gross);
    // Capped like the straddle's post leg: indexation can zero the gain but
    // not push it negative, so the card rows still reconcile.
    const indexationReduction = Math.max(0, gross) - taxable;
    return {
      kind: 'indexed',
      gross, ix, indexedBase, indexedAdjustment, indexationReduction, taxable,
      tax: taxable * effectiveRate,
      heldOverYear,
    };
  };

  // Straddle (post-1985 asset held across 1 July 2027). Market-value split per
  // the Act: deemed disposal at MV@1Jul27 (Subdiv 112-E).
  //   - Pre leg:  (MV − cost base), old law, 50% discount, no indexation.
  //   - Post leg: proceeds − indexed(MV), new law, indexed from the September
  //     2027 quarter.
  // 12-month test uses the FULL holding period — the deemed disposal is
  // disregarded for the discount-eligibility rule (EM 1.56–1.57). Each leg
  // takes its own rate: the pre leg can only be floored by the trust minimum
  // tax, the post leg also by Div 119.
  const scenarioStraddleMV = (proceeds, costBase, marketValue, totalDays, dispDate, client, preRate, postRate, inflation) => {
    const gross        = proceeds - costBase;
    const heldOverYear = totalDays > 365;

    // Pre leg — notional gain on the deemed disposal (deferred to realisation).
    const baseDiscount  = CLIENT_DISCOUNT[client] ?? 0;
    const preGain       = marketValue - costBase;
    const discountRate  = (preGain > 0 && heldOverYear) ? baseDiscount : 0;
    const discountAmount = Math.max(0, preGain) * discountRate;
    const preTaxable    = Math.max(0, preGain) - discountAmount;

    // Post leg — indexation runs on MV over the post-1 July 2027 period only.
    const ix         = indexation(CUTOFF, dispDate, inflation);
    const indexedMV  = marketValue * ix.factor;
    const indexedAdjustment = Math.max(0, indexedMV - marketValue);
    const postGain   = Math.max(0, proceeds - indexedMV);
    // Reduction actually applied by indexation = post-leg gain before
    // indexation minus after. Capped so it can zero the post leg but not push
    // it negative — keeps the card rows reconciling (gross − disc − idx = net).
    const indexationReduction = Math.max(0, proceeds - marketValue) - postGain;

    const preTax  = preTaxable * preRate;
    const postTax = postGain   * postRate;

    return {
      kind: 'straddle-mv',
      gross, marketValue, totalDays, ix,
      preGain, discountRate, discountAmount, preTaxable,
      indexedMV, indexedAdjustment, indexationReduction, postGain,
      preTax, postTax,
      taxable: preTaxable + postGain,
      tax: preTax + postTax,
    };
  };

  // Pre-1985 asset caught at 1 July 2027 (individual/trust). Pre-portion is
  // exempt (pre-CGT); MV@1Jul27 anchors the indexed post leg. The exempt row
  // is gross less the un-indexed post gain, which is MV − cost base inside the
  // cost base–proceeds band and keeps the rows reconciling outside it.
  const scenarioPreCgtCaught = (proceeds, costBase, marketValue, dispDate, indexedRate, inflation) => {
    const gross      = proceeds - costBase;
    const ix         = indexation(CUTOFF, dispDate, inflation);
    const indexedMV  = marketValue * ix.factor;
    const indexedAdjustment = Math.max(0, indexedMV - marketValue);
    const postGross  = Math.max(0, proceeds - marketValue);
    const postGain   = Math.max(0, proceeds - indexedMV);
    const preExempt  = gross - postGross;
    // Capped reduction (see scenarioStraddleMV) — keeps the card reconciling.
    const indexationReduction = postGross - postGain;
    return {
      kind: 'pre-cgt-caught',
      gross, marketValue, preExempt, postGross, ix, indexedMV, indexedAdjustment,
      indexationReduction, postGain,
      taxable: postGain,
      tax: postGain * indexedRate,
    };
  };

  // Pre-1985 asset caught at 1 July 2027 (company/SMSF). Deemed sold and
  // reacquired at MV (s 112-175), so the post gain is proceeds − MV under the
  // entity's existing rules: no indexation, no 30% minimum, the SMSF discount
  // tested on the full holding period. Exempt row built as above.
  const scenarioPreCgtFlat = (proceeds, costBase, marketValue, days, client, rate) => {
    const gross     = proceeds - costBase;
    const postGain  = Math.max(0, proceeds - marketValue);
    const preExempt = gross - postGain;
    const discount  = days > 365 ? (CLIENT_DISCOUNT[client] ?? 0) : 0;
    const discountAmount = postGain * discount;
    const taxable   = postGain - discountAmount;
    return {
      kind: 'pre-cgt-flat',
      gross, marketValue, preExempt, postGain, discount, discountAmount, taxable,
      tax: taxable * rate,
    };
  };

  // --- Render helpers -------------------------------------------------------

  const setPill = (text, klass) => {
    if (!text) { refs.pill.hidden = true; return; }
    refs.pill.hidden = false;
    refs.pill.textContent = text;
    refs.pill.className   = `calc__pill ${klass || ''}`.trim();
  };

  // One pill carries every note that applies, as sentences, so a second
  // assumption (e.g. the estate exemption) never hides the first.
  const setPillNotes = (notes, klass = 'calc__pill--warn') => {
    const text = notes.filter(Boolean).map((t) => (/[.!?]$/.test(t) ? t : `${t}.`)).join(' ');
    setPill(text || null, klass);
  };

  const setFootnote = (el, text) => {
    el.hidden = !text;
    el.textContent = text || '';
  };

  const setPreCard = (state) => {
    if (!state) { refs.cardPre.hidden = true; return; }
    refs.cardPre.hidden = false;
    refs.pTitle.textContent = state.title;
    refs.pSub.textContent   = state.sub;
    refs.pGain.textContent  = fmtMoney(state.gain);
    refs.pRowDiscount.hidden = !state.discountLabel;
    if (state.discountLabel) {
      refs.pDiscountLabel.textContent = state.discountLabel;
      refs.pDiscount.textContent      = fmtMoneyNeg(state.discountAmount || 0);
    }
    refs.pTaxable.textContent = fmtMoney(state.taxable);
    refs.pRate.textContent    = state.rateLabel || fmtPct(state.rate || 0);
    refs.pTax.textContent     = fmtMoney(state.tax);
    setFootnote(refs.pFootnote, state.rateFootnote);
  };

  const setPostCard = (state) => {
    if (!state) { refs.cardPost.hidden = true; return; }
    refs.cardPost.hidden = false;
    refs.nTitle.textContent = state.title;
    refs.nSub.textContent   = state.sub;
    refs.nGain.textContent  = fmtMoney(state.gain);

    // displayMode: 'contribution' shows positive $ (this portion adds to net
    // taxable); 'reduction' shows ($X) (this amount subtracts from gross).
    const fmt = (amount, mode) => mode === 'contribution' ? fmtMoney(amount) : fmtMoneyNeg(amount);

    refs.nRowDiscount.hidden = !state.discountLabel;
    if (state.discountLabel) {
      refs.nDiscountLabel.textContent = state.discountLabel;
      refs.nDiscount.textContent      = fmt(state.discountAmount || 0, state.discountMode);
      refs.nDiscountDetail.innerHTML  = state.discountDetailHTML || '';
    }

    refs.nRowIndexation.hidden = !state.indexationLabel;
    if (state.indexationLabel) {
      refs.nIndexationLabel.textContent = state.indexationLabel;
      refs.nIndexation.textContent      = fmt(state.indexationAmount || 0, state.indexationMode);
      refs.nIndexationDetail.innerHTML  = state.indexationDetailHTML || '';
    }

    refs.nTaxable.textContent = fmtMoney(state.taxable);
    refs.nRate.textContent    = state.rateLabel || fmtPct(state.rate || 0);
    refs.nTax.textContent     = fmtMoney(state.tax);

    setFootnote(refs.nFootnote, state.rateFootnote);

    refs.cardPost.classList.toggle('is-current', !!state.isCurrent);
  };

  // --- Working block --------------------------------------------------------

  const workRow = (label, value, extra = '') =>
    `<div class="work-row${extra}"><span>${label}</span><span>${value}</span></div>`;
  const workTotalRow = (label, value) => workRow(label, value, ' work-row--total');

  // Body contents for the "+ Inputs" disclosure. Form fields (proceeds, cost
  // base, dates) aren't repeated. Callers add days pre/post + indexation
  // factor when those are relevant for the scenario.
  const wHoldingPeriod = (inputs) =>
    workRow('Holding period', `${inputs.days.toLocaleString('en-AU')} days (${(inputs.days/365.25).toFixed(1)} years)`);

  const wGrossGain = (inputs) =>
    workRow('Gross gain', `${fmtMoney(inputs.proceeds)} − ${fmtMoney(inputs.costBase)} = ${fmtMoney(inputs.gross)}`);

  // Quarters, not years: s 960-275 compares CPI quarters, so the projected
  // rate compounds over whole quarters.
  const wIndexationFactor = (inputs, ix, label = 'Indexation factor') => {
    const inflationPct = (inputs.inflation * 100).toFixed(2);
    const result = ix.indexed ? `× ${ix.factor.toFixed(3)}` : '1 or less, so no indexation';
    return workRow(label, `(1 + ${inflationPct}%)^(${ix.quarters} quarters ÷ 4) = ${result}`);
  };

  // Indexation factor for the market-value split — runs from the September
  // 2027 quarter (the deemed reacquisition), not from acquisition.
  const wIndexationFactorPost = (inputs, ix) =>
    wIndexationFactor(inputs, ix, 'Post-2027 indexation factor');

  const wMarketValue = (marketValue) =>
    workRow('Market value 1 Jul 2027', fmtMoney(marketValue));

  const baseInputs = wHoldingPeriod;

  // --- Calculate ------------------------------------------------------------

  const calculate = () => {
    const client    = clientSel.value;
    const costBase  = parseMoney(costBaseInput.value);
    const proceeds  = parseMoney(proceedsInput.value);
    const days      = daysBetween(acqDateInput.value, disposalInput.value);
    const inflation = (parseFloat(inflationInput.value) || 0) / 100;
    const indexable = !!INDEXABLE[client];
    const gross = proceeds - costBase;
    const marketValue = parseMoney(marketValueInput.value);

    const trustType = client === 'trust' ? trustSel.value : null;
    refs.trustField.hidden = client !== 'trust';

    // Asset type only exists for indexable entities — the s 115-102/115-125
    // elections are made by individuals or trustees, not companies/super.
    const assetType     = indexable ? assetSel.value : 'other';
    const resDiscount   = ASSET_DISCOUNT[assetType];
    const isResidential = resDiscount !== undefined;
    refs.assetField.hidden = !indexable;
    refs.assetHint.hidden  = assetType !== 'new-dwelling';

    // Market-value field only matters for straddle / pre-1985-caught states;
    // hidden by default, revealed by those branches below. Elect toggle and
    // third element likewise — revealed only where they change the result.
    refs.mvField.hidden = true;
    refs.electField.hidden = true;
    refs.thirdField.hidden = true;

    // Date validation
    if (days === null) {
      setPill('Enter acquisition & disposal dates', 'calc__pill--warn');
      setPreCard(null); setPostCard(null);
      refs.inflationField.hidden = true;
      refs.workingBody.innerHTML = '';
      return;
    }
    if (days <= 0) {
      setPill('Disposal date must be after acquisition date', 'calc__pill--warn');
      setPreCard(null); setPostCard(null);
      refs.inflationField.hidden = true;
      refs.workingBody.innerHTML = '';
      // Hide the Show working disclosure entirely in this error state.
      document.getElementById('calc-working').hidden = true;
      return;
    }
    document.getElementById('calc-working').hidden = false;

    const acqDate  = new Date(acqDateInput.value);
    const dispDate = new Date(disposalInput.value);
    const acqMs    = acqDate.getTime();
    const dispMs   = dispDate.getTime();
    const cutoffMs = CUTOFF.getTime();
    const preDays  = Math.max(0, (Math.min(dispMs, cutoffMs) - acqMs) / 86_400_000);
    const postDays = Math.max(0, (dispMs - Math.max(acqMs, cutoffMs)) / 86_400_000);
    const isPreCgtAcq = acqDate < PRE_CGT;
    const dispDateLabel = fmtDate(dispDate);

    // Rates. `rate` is the beneficiary/entity rate for the disposal year.
    // Div 119 floors the post-1 July 2027 indexed gain of an individual or
    // trust (indexedRate); the trust minimum tax floors every other component
    // of a discretionary trust's gain from 1 July 2028 (otherRate). A
    // testamentary trust, estate or SDT gets neither.
    const rate          = resolveRate(taxRateSel.value, dispDate);
    const estateExempt  = trustType === 'testamentary';
    const trustMinYear  = dispMs >= TRUST_MIN_FROM.getTime();
    const trustMinTax   = trustType === 'discretionary' && trustMinYear;
    const indexedRate   = indexable && !estateExempt ? Math.max(rate, MIN_TAX) : rate;
    const otherRate     = trustMinTax ? Math.max(rate, MIN_TAX) : rate;
    const minTaxHit     = indexedRate > rate;
    const trustFloorHit = otherRate > rate;
    // The estate exemption earns its pill only where a 30% floor would
    // otherwise have lifted the rate on a taxable component.
    const estateNote = (indexedTaxable, otherTaxable) =>
      (estateExempt && rate < MIN_TAX && (indexedTaxable > 0 || (trustMinYear && otherTaxable > 0)))
        ? ESTATE_NOTE : null;

    // Elect-out into indexation is only a live choice when the retained
    // discount would otherwise apply to a post-cutoff discount gain. A checked
    // box is ignored while the toggle is hidden (e.g. affordable disposals
    // before the cutoff still get their 60%).
    const electAvailable = isResidential && !isPreCgtAcq && postDays > 0 && days > 365 && gross > 0;
    refs.electField.hidden = !electAvailable;
    const electIndexation = electAvailable && electCheck.checked;

    const inputs = { acqDate, dispDate, days, costBase, proceeds, gross, inflation, rate, indexedRate, minTaxHit };
    const wInputs = baseInputs(inputs);

    // --- Edge cases (single-card) ---

    // Pre-1985 exempt — disposed of before the 1 July 2027 catch.
    if (isPreCgtAcq && dispMs < cutoffMs) {
      setPill('Pre-CGT — acquired before 20 September 1985, exempt', 'calc__pill');
      refs.inflationField.hidden = true;
      setPreCard({
        title: `Sell on ${dispDateLabel}`,
        sub: 'Pre-CGT exempt',
        gain: gross,
        discountLabel: 'Pre-CGT exemption',
        discountAmount: Math.max(0, gross),
        taxable: 0,
        rateLabel: 'n/a',
        tax: 0,
      });
      setPostCard(null);
      refs.workingBody.innerHTML = wInputs + wGrossGain(inputs);
      return;
    }

    // Pre-1985 caught (any entity, disposal on/after cutoff). MV@1Jul27
    // anchors the post leg; the pre-portion (MV − cost base) is exempt.
    if (isPreCgtAcq) {
      refs.mvField.hidden = false;
      const outOfBand = marketValue < costBase || marketValue > proceeds;
      const bandNote  = outOfBand ? BAND_NOTE_PRE1985 : null;
      const exemptDetail = (preExempt, postGross) => workRow('Pre-1985 asset', outOfBand
        ? `Gain accrued before 1 July 2027 remains exempt. Market value is outside the cost base–proceeds range, so this is gross gain ${fmtMoney(gross)} − post 1 July 2027 gain ${fmtMoney(postGross)} = ${fmtMoney(preExempt)}.`
        : `Gain accrued before 1 July 2027 remains exempt: market value ${fmtMoney(marketValue)} − cost base ${fmtMoney(costBase)} = ${fmtMoney(preExempt)}.`);
      const postDaysRow = workRow('Days post 1 July 2027', Math.round(postDays).toLocaleString('en-AU'));

      // Company / SMSF — existing rules on the post gain (s 112-175).
      if (!indexable) {
        const result = scenarioPreCgtFlat(proceeds, costBase, marketValue, days, client, rate);
        const isCompany = client === 'company';
        const discountPct = (result.discount * 100).toFixed(2);
        setPillNotes([PRE1985_NOTE, bandNote]);
        refs.inflationField.hidden = true;
        setPostCard({
          title: `Sell on ${dispDateLabel}`,
          sub: isCompany ? 'Company rate on post 1 July 2027 portion' : 'Discount on post 1 July 2027 portion',
          isCurrent: true,
          gain: gross,
          discountLabel: 'Pre 1 July 2027 portion (exempt)',
          discountAmount: result.preExempt,
          discountDetailHTML: exemptDetail(result.preExempt, result.postGain),
          indexationLabel: isCompany ? null : `Post 1 July 2027 ${discountPct}% discount`,
          indexationAmount: result.discountAmount,
          indexationDetailHTML: [
            workRow('Post 1 July 2027 gain', `${fmtMoney(proceeds)} − ${fmtMoney(marketValue)} = ${fmtMoney(result.postGain)}`),
            workRow(`× ${discountPct}% discount`, fmtMoney(result.discountAmount)),
          ].join(''),
          taxable: result.taxable,
          rateLabel: `${fmtPct(rate)}*`,
          tax: result.tax,
          rateFootnote: isCompany
            ? '* Pre 1 July 2027 portion exempt (pre-CGT); post portion at the company rate, with no discount, indexation or 30% minimum.'
            : '* Pre 1 July 2027 portion exempt (pre-CGT); post portion at the fund’s rate after the 33.33% discount, with no indexation or 30% minimum.',
        });
        setPreCard(null);
        refs.workingBody.innerHTML = wInputs +
          wMarketValue(marketValue) +
          postDaysRow +
          wGrossGain(inputs);
        return;
      }

      // Individual / trust — indexed post leg with the 30% floor.
      const result = scenarioPreCgtCaught(proceeds, costBase, marketValue, dispDate, indexedRate, inflation);
      setPillNotes([PRE1985_NOTE, bandNote, estateNote(result.postGain, 0)]);
      refs.inflationField.hidden = false;
      const indexDetail = [
        workRow('Market value 1 Jul 2027', fmtMoney(result.marketValue)),
        workRow('Post-2027 quarters',      result.ix.quarters),
        workRow('Indexation factor',       `× ${result.ix.factor.toFixed(3)}`),
        workRow('Indexed cost base',       fmtMoney(result.indexedMV)),
      ].join('');
      setPostCard({
        title: `Sell on ${dispDateLabel}`,
        sub: 'Indexation on post 1 July 2027 portion',
        isCurrent: true,
        gain: gross,
        discountLabel: 'Pre 1 July 2027 portion (exempt)',
        discountAmount: result.preExempt,
        discountDetailHTML: exemptDetail(result.preExempt, result.postGross),
        indexationLabel: 'Post 1 July 2027 indexation adj.',
        indexationAmount: result.indexationReduction,
        indexationDetailHTML: indexDetail,
        taxable: result.taxable,
        rateLabel: `${fmtPct(indexedRate)}*`,
        tax: result.tax,
        rateFootnote: estateExempt
          ? '* Pre 1 July 2027 portion exempt (pre-CGT); post portion at the beneficiary’s marginal rate, with no 30% minimum.'
          : '* Pre 1 July 2027 portion exempt (pre-CGT); post portion at the higher of the entity’s marginal rate or 30%.',
      });
      setPreCard(null);
      refs.workingBody.innerHTML = wInputs +
        wMarketValue(result.marketValue) +
        postDaysRow +
        wGrossGain(inputs) +
        wIndexationFactorPost(inputs, result.ix);
      return;
    }

    // Capital loss
    if (gross < 0) {
      setPill(`Capital loss — ${fmtMoney(Math.abs(gross))} carry-forward`, 'calc__pill--loss');
      refs.inflationField.hidden = true;
      setPreCard({
        title: `Sell on ${dispDateLabel}`,
        sub: 'Capital loss',
        gain: gross,
        discountLabel: null,
        taxable: 0,
        rateLabel: 'n/a',
        tax: 0,
      });
      setPostCard(null);
      refs.workingBody.innerHTML = wInputs + wGrossGain(inputs);
      return;
    }

    // Zero gain
    if (gross === 0) {
      setPill('No capital gain', 'calc__pill--warn');
      refs.inflationField.hidden = true;
      setPreCard({
        title: `Sell on ${dispDateLabel}`,
        sub: 'No gain',
        gain: 0,
        discountLabel: null,
        taxable: 0,
        rateLabel: 'n/a',
        tax: 0,
      });
      setPostCard(null);
      refs.workingBody.innerHTML = wInputs + wGrossGain(inputs);
      return;
    }

    // Sub-12-month — no discount, no indexation, full gain taxed (floored by
    // the trust minimum tax for a discretionary trust from 1 July 2028).
    if (days <= 365) {
      setPillNotes([estateNote(0, gross)]);
      refs.inflationField.hidden = true;
      setPreCard({
        title: `Sell on ${dispDateLabel}`,
        sub: 'No discount',
        gain: gross,
        discountLabel: null,
        taxable: gross,
        rate: otherRate,
        rateLabel: trustFloorHit ? `${fmtPct(otherRate)}*` : null,
        tax: gross * otherRate,
        rateFootnote: trustFloorHit ? `* ${TRUST_MIN_NOTE}` : null,
      });
      setPostCard(null);
      refs.workingBody.innerHTML = wInputs + wGrossGain(inputs);
      return;
    }

    // Non-indexable (SMSF, Company) — single card, flat discount path
    if (!indexable) {
      const result = scenarioDiscount(proceeds, costBase, days, client, rate);
      setPill(null);
      refs.inflationField.hidden = true;
      const discountPct = (result.discount * 100).toFixed(result.discount === 1/3 ? 2 : 0);
      const sub = client === 'company' ? 'No discount' : 'Flat rate discount';
      setPreCard({
        title: `Sell on ${dispDateLabel}`,
        sub,
        gain: gross,
        discountLabel: client === 'company' ? '0% discount (companies excluded)' : `${discountPct}% discount`,
        discountAmount: result.discountAmount,
        taxable: result.taxable,
        rate,
        tax: result.tax,
      });
      setPostCard(null);
      refs.workingBody.innerHTML = wInputs + wGrossGain(inputs);
      return;
    }

    // --- Residential elections (s 115-102 / s 115-125) — retained discount ---
    // Default path under the Act: the discount continues (50% new dwelling,
    // 60% affordable), with no 1 July 2027 deemed split and no 30% minimum
    // tax (deemed-disposal carve-out (1)(e); s 119-5(2)(b)-(c)). The trust
    // minimum tax still reaches a discretionary trust's gain from 1 July 2028.
    // Electing indexation falls through to the ordinary paths below.
    // New-dwelling disposals before the cutoff take the ordinary 50% path —
    // s 115-102 only matters for events on or after 1 July 2027.
    if (isResidential && !electIndexation && (postDays > 0 || assetType === 'affordable')) {
      const discountAmount = gross * resDiscount;
      const taxable = gross - discountAmount;
      const pct = Math.round(resDiscount * 100);
      refs.inflationField.hidden = true;
      setPillNotes([assetType === 'affordable' ? AFFORDABLE_NOTE : null, estateNote(0, taxable)]);
      setPreCard({
        title: `Sell on ${dispDateLabel}`,
        sub: postDays > 0 ? 'Retained discount — no 1 July 2027 split' : 'Affordable housing discount',
        gain: gross,
        discountLabel: assetType === 'affordable' ? `${pct}% discount (s 115-125)` : `${pct}% discount (s 115-102)`,
        discountAmount,
        taxable,
        rate: otherRate,
        rateLabel: trustFloorHit ? `${fmtPct(otherRate)}*` : null,
        tax: taxable * otherRate,
        rateFootnote: trustFloorHit ? `* ${TRUST_MIN_NOTE}` : null,
      });
      setPostCard(null);
      refs.workingBody.innerHTML = wInputs + wGrossGain(inputs);
      return;
    }

    // --- Indexable scenarios (individual/trust) ---

    // Disposal pre 1 July 2027 → discount only, no card-post. No floor of any
    // kind applies before the cutoff.
    if (postDays === 0) {
      const result = scenarioDiscount(proceeds, costBase, days, client, rate);
      setPill(null);
      refs.inflationField.hidden = true;
      setPreCard({
        title: `Sell on ${dispDateLabel}`,
        sub: 'Flat rate discount',
        gain: gross,
        discountLabel: '50% discount',
        discountAmount: result.discountAmount,
        taxable: result.taxable,
        rate,
        tax: result.tax,
      });
      setPostCard(null);
      refs.workingBody.innerHTML = wInputs + wGrossGain(inputs);
      return;
    }

    // Acquired post 1 July 2027 → indexation only, no card-pre. The only path
    // that indexes the original cost base, so the only one that asks for the
    // third element (clamped to 0..cost base).
    if (preDays === 0) {
      refs.thirdField.hidden = false;
      const third  = Math.min(Math.max(0, parseMoney(thirdInput.value)), Math.max(0, costBase));
      const result = scenarioIndexed(proceeds, costBase, third, days, acqDate, dispDate, indexedRate, inflation);
      setPillNotes([estateNote(result.taxable, 0)]);
      refs.inflationField.hidden = false;
      const indexDetail = [
        workRow('Quarters indexed',  result.ix.quarters),
        workRow('Indexation factor', `× ${result.ix.factor.toFixed(3)}`),
        workRow('Indexed cost base', fmtMoney(result.indexedBase)),
      ].join('');
      setPostCard({
        title: `Sell on ${dispDateLabel}`,
        sub: 'Indexation',
        isCurrent: true,
        gain: gross,
        discountLabel: null,
        indexationLabel: 'Indexation cost base adjustment',
        indexationAmount: result.indexationReduction,
        indexationDetailHTML: indexDetail,
        taxable: result.taxable,
        rateLabel: minTaxHit ? `${fmtPct(indexedRate)} (30% min)` : fmtPct(indexedRate),
        tax: result.tax,
      });
      setPreCard(null);
      refs.workingBody.innerHTML = wInputs +
        (third > 0 ? workRow('Third element (not indexed)', `${fmtMoney(third)} of the ${fmtMoney(costBase)} cost base`) : '') +
        wGrossGain(inputs) +
        wIndexationFactor(inputs, result.ix);
      return;
    }

    // --- Straddle: dates straddle 1 July 2027 — two cards ---
    // Card 2 splits the gain at the 1 July 2027 market value (deemed disposal).
    refs.inflationField.hidden = false;
    refs.mvField.hidden = false;

    // The two-leg split is well-defined only when the 1 July 2027 market value
    // sits between the cost base and the proceeds — then both legs are gains.
    // Outside that band one leg is a notional capital loss; netting it against
    // the other leg (loss-ordering vs the discount and the 30% floor) isn't
    // modelled, so the figure can overstate. Flag it rather than mislead.
    const outOfBand = marketValue < costBase || marketValue > proceeds;

    // Card 1 is a 2026-27 disposal; card 2's deferred pre leg is assessed in
    // the year of the actual disposal, so both its legs take that year's rate.
    const preCardRate = resolveRate(taxRateSel.value, LAST_DISCOUNT_DAY);
    const sDisc = scenarioDiscount(proceeds, costBase, days, client, preCardRate);
    const sStr  = scenarioStraddleMV(proceeds, costBase, marketValue, days, dispDate, client, otherRate, indexedRate, inflation);

    setPillNotes([
      outOfBand ? 'Market value is outside the cost base–proceeds range — a notional capital loss arises on one leg that this calculator doesn’t net. Treat the split as indicative.' : null,
      estateNote(sStr.postGain, sStr.preTaxable),
    ]);

    // Card 1 — pure-discount hypothetical ("Sell by 30 Jun 2027")
    setPreCard({
      title: 'Sell by 30 Jun 2027',
      sub: 'Flat rate discount',
      gain: sDisc.gross,
      discountLabel: '50% discount',
      discountAmount: sDisc.discountAmount,
      taxable: sDisc.taxable,
      rate: preCardRate,
      tax: sDisc.tax,
    });

    // Card 2 — at entered dates: market-value split (pre-discount + post-index).
    // Reduction framing: row values shown as ($X), summing with gross to give
    // net taxable. preReduction = 50% of the pre-1 Jul 2027 notional gain
    // (MV − cost base); postReduction = indexation uplift on MV. These two
    // reductions and the gross satisfy: gross − pre − post = net taxable.
    const postDaysStr = Math.round(postDays).toLocaleString('en-AU');
    const discountPct = (sStr.discountRate * 100).toFixed(0);
    const preReduction  = sStr.discountAmount;
    const postReduction = sStr.indexationReduction;

    const discountDetail = [
      workRow('Notional gain to 1 Jul 2027', `${fmtMoney(marketValue)} − ${fmtMoney(costBase)} = ${fmtMoney(sStr.preGain)}`),
      workRow(`× ${discountPct}% discount`,  fmtMoney(preReduction)),
    ].join('');

    const indexationDetail = [
      workRow('Market value 1 Jul 2027', fmtMoney(sStr.marketValue)),
      workRow('Post-2027 quarters',      sStr.ix.quarters),
      workRow('Indexation factor',       `× ${sStr.ix.factor.toFixed(3)}`),
      workRow('Indexed cost base',       fmtMoney(sStr.indexedMV)),
    ].join('');

    let rateFootnote = '* Pre 1 July 2027 portion at the entity’s marginal rate (deferred to realisation); post portion at the higher of the marginal rate or 30%.';
    if (estateExempt) {
      rateFootnote = '* Both portions at the beneficiary’s marginal rate, the pre 1 July 2027 portion deferred to realisation. No 30% minimum applies to a testamentary trust, deceased estate or SDT.';
    } else if (trustFloorHit) {
      rateFootnote = `* Both portions at 30%, the pre 1 July 2027 portion deferred to realisation. ${TRUST_MIN_NOTE}`;
    }

    setPostCard({
      title: `Sell on ${dispDateLabel}`,
      sub: 'Market-value split',
      isCurrent: true,
      gain: sStr.gross,
      discountLabel: 'Pre 1 July 2027 discount',
      discountAmount: preReduction,
      discountDetailHTML: discountDetail,
      indexationLabel: 'Post 1 July 2027 indexation adj.',
      indexationAmount: postReduction,
      indexationDetailHTML: indexationDetail,
      taxable: sStr.taxable,
      rateLabel: `${fmtPct(Math.max(otherRate, indexedRate))}*`,
      tax: sStr.tax,
      rateFootnote,
    });

    // Inputs body: holding period + market value + post-2027 days
    // + gross gain formula + post-period indexation factor.
    refs.workingBody.innerHTML = wInputs +
      wMarketValue(marketValue) +
      workRow('Days post 1 July 2027', postDaysStr) +
      wGrossGain(inputs) +
      wIndexationFactorPost(inputs, sStr.ix);
  };

  // --- Wire up --------------------------------------------------------------

  clientSel.addEventListener('change', () => {
    renderRateOptions(clientSel.value);
    calculate();
  });
  form.addEventListener('input',  calculate);
  form.addEventListener('change', calculate);
  inflationInput.addEventListener('input', calculate);

  renderRateOptions(clientSel.value);
  calculate();
})();
