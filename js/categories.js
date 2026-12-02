/*
 * Category definitions: which fields each asset class has, which appear in the
 * table, and which extra computed columns to show. The UI is generated from this.
 */
(function (root) {
  'use strict';

  const OTHER_TYPES = [
    'PPF', 'NPS', 'Fixed Deposit (FD)', 'Recurring Deposit (RD)', 'Corporate FD',
    'Bonds / Debentures', 'NSC', 'KVP', 'Sukanya Samriddhi (SSY)',
    'Senior Citizen Savings (SCSS)', 'Post Office MIS', 'Post Office Time Deposit',
    'REIT / InvIT', 'Crypto', 'Unlisted / Pre-IPO shares', 'ULIP / Endowment policy',
    'Savings / Cash', 'P2P lending', 'Chit fund', 'Loan given', 'Gratuity', 'Other',
  ];

  /** Types funded by repeated contributions, where a simple CAGR would understate returns. */
  const CONTRIBUTORY = ['PPF', 'NPS', 'Recurring Deposit (RD)', 'Sukanya Samriddhi (SSY)', 'ULIP / Endowment policy', 'Savings / Cash', 'Chit fund', 'Gratuity'];

  const CATEGORIES = [
    {
      id: 'stocks', label: 'Stocks', singular: 'stock', titleKey: 'name', color: 'var(--c1)', cagr: () => true,
      blurb: 'Equity shares held in your demat accounts.',
      fields: [
        { key: 'name', label: 'Company / symbol', short: 'Stock', type: 'text', required: true, table: true, placeholder: 'e.g. RELIANCE' },
        { key: 'exchange', label: 'Exchange', type: 'select', options: ['NSE', 'BSE', 'NASDAQ', 'NYSE', 'Other'], table: true },
        { key: 'qty', label: 'Quantity', short: 'Qty', type: 'number', required: true, table: true, step: 'any' },
        { key: 'avgPrice', label: 'Avg. buy price (₹)', short: 'Avg price', type: 'number', required: true, table: true, money: true, step: 'any' },
        { key: 'currentPrice', label: 'Current price (₹)', short: 'Price', type: 'number', table: true, money: true, inline: true, step: 'any', hint: 'Blank = use buy price' },
        { key: 'sector', label: 'Sector', type: 'text', table: true },
        { key: 'buyDate', label: 'First buy date', type: 'date' },
        { key: 'broker', label: 'Broker / demat', type: 'text' },
        { key: 'notes', label: 'Notes', type: 'textarea' },
      ],
    },
    {
      id: 'mf', label: 'Mutual Funds', singular: 'mutual fund', titleKey: 'scheme', color: 'var(--c2)', cagr: (it) => it.mode === 'Lump sum',
      blurb: 'SIP and lump-sum mutual fund investments.',
      fields: [
        { key: 'scheme', label: 'Scheme name', short: 'Scheme', type: 'text', required: true, table: true, placeholder: 'e.g. Parag Parikh Flexi Cap – Direct Growth' },
        { key: 'amc', label: 'AMC', type: 'text' },
        { key: 'fundType', label: 'Category', type: 'select', table: true, options: ['Equity – Large cap', 'Equity – Mid cap', 'Equity – Small cap', 'Equity – Flexi / Multi cap', 'ELSS (tax saver)', 'Index fund / ETF', 'Hybrid', 'Debt', 'Liquid / Overnight', 'International', 'Other'] },
        { key: 'mode', label: 'Mode', type: 'select', options: ['SIP', 'Lump sum', 'SIP + Lump sum'], table: true },
        { key: 'invested', label: 'Amount invested (₹)', type: 'number', required: true, money: true, step: 'any' },
        { key: 'units', label: 'Units held', short: 'Units', type: 'number', table: true, step: 'any' },
        { key: 'nav', label: 'Current NAV (₹)', short: 'NAV', type: 'number', table: true, money: true, inline: true, step: 'any', hint: 'Value = units × NAV' },
        { key: 'sipAmount', label: 'Monthly SIP (₹)', type: 'number', money: true, step: 'any' },
        { key: 'sipDay', label: 'SIP date (day of month)', type: 'number', min: 1, max: 31 },
        { key: 'folio', label: 'Folio number', type: 'text' },
        { key: 'startDate', label: 'Start date', type: 'date' },
        { key: 'notes', label: 'Notes', type: 'textarea' },
      ],
    },
    {
      id: 'metals', label: 'Gold & Silver', singular: 'gold / silver holding', titleKey: 'description', color: 'var(--c3)', cagr: () => true,
      blurb: 'Physical, digital and paper gold, silver and platinum. Set today\'s rates once and every holding is revalued.',
      fields: [
        { key: 'description', label: 'Description', type: 'text', required: true, table: true, placeholder: 'e.g. Wedding necklace' },
        { key: 'metal', label: 'Metal', type: 'select', options: ['Gold', 'Silver', 'Platinum'], required: true, table: true },
        { key: 'form', label: 'Form', type: 'select', table: true, options: ['Jewellery', 'Coin / Bar', 'Digital gold', 'Sovereign Gold Bond (SGB)', 'Gold / Silver ETF', 'Gold / Silver mutual fund'] },
        { key: 'purity', label: 'Purity', type: 'select', table: true, options: ['Fine (24K / 999)', '22K (916)', '18K (750)', '14K (585)', 'Sterling silver (925)'] },
        { key: 'weight', label: 'Weight (grams / units)', short: 'Grams', type: 'number', table: true, step: 'any' },
        { key: 'purchasePrice', label: 'Total purchase cost (₹)', type: 'number', required: true, money: true, step: 'any' },
        { key: 'currentValue', label: 'Current value override (₹)', type: 'number', money: true, step: 'any', hint: 'Optional. Leave blank to value at weight × rate × purity' },
        { key: 'purchaseDate', label: 'Purchase date', type: 'date' },
        { key: 'location', label: 'Kept at / platform', type: 'text', placeholder: 'e.g. Bank locker, RBI Retail Direct' },
        { key: 'notes', label: 'Notes', type: 'textarea' },
      ],
    },
    {
      id: 'property', label: 'Property', singular: 'property', titleKey: 'name', color: 'var(--c4)', cagr: () => true,
      blurb: 'Houses, flats, plots and land. Home loans are subtracted to give net equity.',
      fields: [
        { key: 'name', label: 'Property name', short: 'Property', type: 'text', required: true, table: true, placeholder: 'e.g. 2BHK, Whitefield' },
        { key: 'propType', label: 'Type', type: 'select', table: true, options: ['Residential – Flat', 'Residential – House / Villa', 'Plot / Land', 'Agricultural land', 'Commercial', 'Under construction'] },
        { key: 'location', label: 'Location', type: 'text', table: true },
        { key: 'purchasePrice', label: 'Purchase price (₹)', type: 'number', required: true, money: true, step: 'any' },
        { key: 'otherCosts', label: 'Stamp duty, registration & other costs (₹)', type: 'number', money: true, step: 'any' },
        { key: 'marketValue', label: 'Current market value (₹)', short: 'Market value', type: 'number', money: true, inline: true, table: true, step: 'any' },
        { key: 'loanOutstanding', label: 'Loan outstanding (₹)', type: 'number', money: true, step: 'any' },
        { key: 'emi', label: 'Monthly EMI (₹)', type: 'number', money: true, step: 'any' },
        { key: 'rent', label: 'Monthly rental income (₹)', type: 'number', money: true, step: 'any' },
        { key: 'purchaseDate', label: 'Purchase date', type: 'date' },
        { key: 'notes', label: 'Notes', type: 'textarea' },
      ],
      extraCols: [
        { key: '_loan', label: 'Loan', money: true, get: (r) => r.v.liability },
        { key: '_equity', label: 'Net equity', money: true, get: (r) => r.v.equity },
      ],
    },
    {
      id: 'epf', label: 'EPFO', singular: 'EPF account', titleKey: 'employer', color: 'var(--c5)',
      blurb: 'Employees\' Provident Fund (incl. VPF). Copy figures from your EPFO passbook. EPS (pension) is shown for reference but not counted in value.',
      fields: [
        { key: 'employer', label: 'Employer / establishment', short: 'Employer', type: 'text', required: true, table: true },
        { key: 'uan', label: 'UAN', type: 'text', table: true },
        { key: 'memberId', label: 'Member ID', type: 'text' },
        { key: 'employeeShare', label: 'Employee share incl. VPF (₹)', short: 'Your share', type: 'number', required: true, money: true, table: true, step: 'any' },
        { key: 'employerShare', label: 'Employer share (₹)', short: 'Employer share', type: 'number', money: true, table: true, step: 'any' },
        { key: 'interest', label: 'Interest earned (₹)', short: 'Interest', type: 'number', money: true, table: true, step: 'any', hint: 'Total interest credited so far' },
        { key: 'epsBalance', label: 'Pension (EPS) contribution (₹)', type: 'number', money: true, step: 'any' },
        { key: 'monthlyEmployee', label: 'Monthly employee contribution (₹)', type: 'number', money: true, step: 'any' },
        { key: 'monthlyEmployer', label: 'Monthly employer contribution (₹)', type: 'number', money: true, step: 'any' },
        { key: 'rate', label: 'Interest rate (% p.a.)', type: 'number', step: 'any', placeholder: '8.25' },
        { key: 'joinDate', label: 'Date of joining', type: 'date' },
        { key: 'asOn', label: 'Passbook as on', short: 'As on', type: 'date', table: true },
        { key: 'status', label: 'Status', type: 'select', options: ['Active', 'Previous employer – not transferred', 'Transferred', 'Withdrawn'], table: true },
        { key: 'notes', label: 'Notes', type: 'textarea' },
      ],
    },
    {
      id: 'others', label: 'Others', singular: 'investment', titleKey: 'name', color: 'var(--c6)', cagr: (it) => !it.monthly && !CONTRIBUTORY.includes(it.type),
      blurb: 'PPF, NPS, FD, RD, bonds, small-savings schemes, crypto, REITs, insurance policies, cash and anything else.',
      fields: [
        { key: 'name', label: 'Name', type: 'text', required: true, table: true, placeholder: 'e.g. SBI PPF' },
        { key: 'type', label: 'Type', type: 'select', options: OTHER_TYPES, required: true, table: true },
        { key: 'institution', label: 'Bank / institution', short: 'Institution', type: 'text', table: true },
        { key: 'invested', label: 'Amount invested (₹)', type: 'number', required: true, money: true, step: 'any' },
        { key: 'currentValue', label: 'Current value (₹)', type: 'number', money: true, inline: true, step: 'any', hint: 'FD / NSC / KVP / bonds: leave blank to estimate from rate & start date' },
        { key: 'rate', label: 'Interest rate (% p.a.)', short: 'Rate', type: 'number', table: true, step: 'any' },
        { key: 'startDate', label: 'Start date', type: 'date' },
        { key: 'maturityDate', label: 'Maturity date', short: 'Matures', type: 'date', table: true },
        { key: 'monthly', label: 'Monthly contribution (₹)', type: 'number', money: true, step: 'any', hint: 'For RD, NPS, PPF etc.' },
        { key: 'accountNo', label: 'Account / policy no.', type: 'text' },
        { key: 'nominee', label: 'Nominee', type: 'text' },
        { key: 'notes', label: 'Notes', type: 'textarea' },
      ],
    },
  ];

  root.CATEGORIES = CATEGORIES;
  root.OTHER_TYPES = OTHER_TYPES;
})(typeof self !== 'undefined' ? self : this);
