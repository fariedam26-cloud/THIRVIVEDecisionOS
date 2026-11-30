import type { Bill, Client, Dataset, Employee, FxRate, HistoryWeek, Invoice, RecurringItem } from '../../domain/types.ts'
import { addDays, nextWorkingDay, toDay } from '../../engine/calendar.ts'
import { mulberry32, normal } from '../../engine/prng.ts'

// "Nile & Ink Studio": 28-person creative & digital agency in Zamalek, Cairo.
// Money is minor units: EGP piastres / USD cents. E(1_000) = EGP 1,000.
const E = (egp: number) => Math.round(egp * 100)
const U = (usd: number) => Math.round(usd * 100)

export const AS_OF = '2025-12-14' // Sunday — week 1 starts here

const clients: Client[] = [
  { id: 'c-delta', name: 'Delta Agro Foods', nameAr: 'دلتا للصناعات الغذائية', sector: 'FMCG', kind: 'retainer', currency: 'EGP', monthlyFee: E(1_120_000), termsDays: 45, avgDaysLate: 18, lateStd: 9, startDate: '2023-03-01' },
  { id: 'c-orbit', name: 'Orbit Telecom', nameAr: 'أوربت للاتصالات', sector: 'Telecom', kind: 'retainer', currency: 'EGP', monthlyFee: E(340_000), termsDays: 30, avgDaysLate: 16, lateStd: 6, startDate: '2024-01-01' },
  { id: 'c-hayah', name: 'Hayah Hospitals', nameAr: 'مستشفيات حياة', sector: 'Healthcare', kind: 'retainer', currency: 'EGP', monthlyFee: E(220_000), termsDays: 30, avgDaysLate: 22, lateStd: 10, startDate: '2024-06-01' },
  { id: 'c-masr', name: 'Masr Pay', nameAr: 'مصر باي', sector: 'Fintech', kind: 'retainer', currency: 'EGP', monthlyFee: E(180_000), termsDays: 30, avgDaysLate: 6, lateStd: 3, startDate: '2024-09-01' },
  { id: 'c-noor', name: 'Al Noor Holdings (Dubai)', nameAr: 'النور القابضة (دبي)', sector: 'Hospitality', kind: 'retainer', currency: 'USD', monthlyFee: U(6_500), termsDays: 30, avgDaysLate: 14, lateStd: 5, startDate: '2024-04-01' },
  { id: 'c-fjord', name: 'Fjord Studio (Oslo)', nameAr: 'فيورد ستوديو (أوسلو)', sector: 'Design', kind: 'retainer', currency: 'USD', monthlyFee: U(3_800), termsDays: 30, avgDaysLate: 4, lateStd: 2, startDate: '2025-02-01' },
  { id: 'c-sahel', name: 'Sahel Developments', nameAr: 'الساحل للتطوير العقاري', sector: 'Real estate', kind: 'retainer', currency: 'EGP', monthlyFee: E(150_000), termsDays: 45, avgDaysLate: 25, lateStd: 12, startDate: '2024-11-01' },
  { id: 'c-bunn', name: 'Bunn Coffee Co.', nameAr: 'بُن للقهوة', sector: 'F&B', kind: 'retainer', currency: 'EGP', monthlyFee: E(95_000), termsDays: 30, avgDaysLate: 8, lateStd: 4, startDate: '2025-05-01' },
  { id: 'c-nile', name: 'Nile Cruises Group', nameAr: 'مجموعة النيل للرحلات', sector: 'Tourism', kind: 'project', currency: 'EGP', monthlyFee: 0, termsDays: 30, avgDaysLate: 15, lateStd: 7, startDate: '2025-08-01' },
  { id: 'c-edu', name: 'EduTech Misr', nameAr: 'إديوتك مصر', sector: 'Education', kind: 'project', currency: 'EGP', monthlyFee: 0, termsDays: 30, avgDaysLate: 10, lateStd: 5, startDate: '2025-09-01' },
  { id: 'c-pharos', name: 'Pharos Pharma', nameAr: 'فاروس فارما', sector: 'Pharma', kind: 'project', currency: 'EGP', monthlyFee: 0, termsDays: 30, avgDaysLate: 34, lateStd: 8, startDate: '2025-10-01' },
  { id: 'c-capital', name: 'New Capital Authority', nameAr: 'هيئة العاصمة الجديدة', sector: 'Government', kind: 'project', currency: 'EGP', monthlyFee: 0, termsDays: 30, avgDaysLate: 40, lateStd: 15, startDate: '2025-07-01' },
  { id: 'c-zamalek', name: 'Zamalek Atelier', nameAr: 'أتيليه الزمالك', sector: 'Fashion', kind: 'project', currency: 'EGP', monthlyFee: 0, termsDays: 30, avgDaysLate: 8, lateStd: 4, startDate: '2025-11-01' },
  { id: 'c-sewedy', name: 'Sewedy Motors', nameAr: 'السويدي موتورز', sector: 'Automotive', kind: 'project', currency: 'EGP', monthlyFee: 0, termsDays: 45, avgDaysLate: 5, lateStd: 3, startDate: '2025-11-15' },
]

function retainerInvoices(): Invoice[] {
  const out: Invoice[] = []
  let n = 2100
  for (const c of clients) {
    if (c.kind !== 'retainer') continue
    for (const issue of ['2025-10-01', '2025-11-01', '2025-12-01']) {
      const due = addDays(issue, c.termsDays)
      const expected = nextWorkingDay(addDays(due, c.avgDaysLate))
      const open = toDay(expected) >= toDay(AS_OF)
      const vat = c.currency === 'EGP' ? Math.round(c.monthlyFee * 0.14) : 0
      out.push({
        id: `R-${n++}`,
        clientId: c.id,
        issueDate: issue,
        dueDate: due,
        net: c.monthlyFee,
        vat,
        currency: c.currency,
        status: open ? 'open' : 'paid',
        paidDate: open ? undefined : expected,
        memo: 'retainer',
      })
    }
  }
  return out
}

const P = (id: string, clientId: string, issueDate: string, termsDays: number, net: number, memo: string): Invoice => ({
  id,
  clientId,
  issueDate,
  dueDate: addDays(issueDate, termsDays),
  net: E(net),
  vat: E(net * 0.14),
  currency: 'EGP',
  status: 'open',
  memo,
})

const projectInvoices: Invoice[] = [
  { ...P('P-1038', 'c-nile', '2025-09-15', 30, 380_000, 'Rebrand · discovery'), status: 'paid', paidDate: '2025-10-30' },
  P('P-1041', 'c-nile', '2025-11-10', 30, 480_000, 'Rebrand · identity system'),
  P('P-1042', 'c-nile', '2026-01-20', 30, 420_000, 'Rebrand · rollout'),
  P('P-1043', 'c-edu', '2025-11-25', 30, 360_000, 'App launch · design'),
  P('P-1044', 'c-edu', '2026-02-01', 30, 300_000, 'App launch · campaign'),
  P('P-1045', 'c-pharos', '2025-12-01', 30, 640_000, 'Ramadan campaign · production'),
  P('P-1046', 'c-pharos', '2026-01-15', 30, 380_000, 'Ramadan campaign · media'),
  P('P-1047', 'c-capital', '2025-10-20', 30, 900_000, 'Wayfinding · phase 1'),
  P('P-1048', 'c-capital', '2026-01-05', 30, 750_000, 'Wayfinding · phase 2'),
  P('P-1049', 'c-zamalek', '2025-12-08', 30, 280_000, 'E-commerce · build'),
  P('P-1050', 'c-sewedy', '2025-12-12', 45, 520_000, 'Model launch · event'),
]

const vendors: Dataset['vendors'] = [
  { id: 'v-landlord', name: 'Zamalek Towers Mgmt', nameAr: 'إدارة أبراج الزمالك', category: 'rent', currency: 'EGP', termsDays: 0, serviceCriticality: 1 },
  { id: 'v-adobe', name: 'Adobe Creative Cloud', nameAr: 'أدوبي', category: 'saas', currency: 'USD', termsDays: 0, serviceCriticality: 0.9 },
  { id: 'v-figma', name: 'Figma', nameAr: 'فيجما', category: 'saas', currency: 'USD', termsDays: 0, serviceCriticality: 0.8 },
  { id: 'v-aws', name: 'AWS', nameAr: 'أمازون ويب سيرفيسز', category: 'cloud', currency: 'USD', termsDays: 0, serviceCriticality: 0.9 },
  { id: 'v-google', name: 'Google Workspace', nameAr: 'جوجل ورك سبيس', category: 'saas', currency: 'USD', termsDays: 0, serviceCriticality: 0.9 },
  { id: 'v-monday', name: 'Monday.com', nameAr: 'منداي', category: 'saas', currency: 'USD', termsDays: 0, serviceCriticality: 0.3 },
  { id: 'v-maxon', name: 'Maxon (Cinema 4D)', nameAr: 'ماكسون', category: 'saas', currency: 'USD', termsDays: 0, serviceCriticality: 0.4 },
  { id: 'v-te', name: 'Telecom Egypt Business', nameAr: 'المصرية للاتصالات', category: 'utilities', currency: 'EGP', termsDays: 0, serviceCriticality: 0.9 },
  { id: 'v-clean', name: 'CleanPro Facilities', nameAr: 'كلين برو', category: 'utilities', currency: 'EGP', termsDays: 0, serviceCriticality: 0.2 },
  { id: 'v-lease', name: 'Raya Equipment Leasing', nameAr: 'راية لتأجير المعدات', category: 'equipment', currency: 'EGP', termsDays: 0, serviceCriticality: 0.6 },
  { id: 'v-allianz', name: 'Allianz Egypt', nameAr: 'أليانز مصر', category: 'insurance', currency: 'EGP', termsDays: 0, serviceCriticality: 0.7 },
  { id: 'v-studio', name: 'Lumière Production House', nameAr: 'لوميير للإنتاج', category: 'production', currency: 'EGP', termsDays: 30, serviceCriticality: 0.6 },
  { id: 'v-print', name: 'Al Ahram Print', nameAr: 'الأهرام للطباعة', category: 'production', currency: 'EGP', termsDays: 30, serviceCriticality: 0.4 },
  { id: 'v-free', name: 'Freelance collective', nameAr: 'مستقلون', category: 'freelance', currency: 'EGP', termsDays: 21, serviceCriticality: 0.5 },
  { id: 'v-events', name: 'Stagecraft Events', nameAr: 'ستيدج كرافت للفعاليات', category: 'production', currency: 'EGP', termsDays: 30, serviceCriticality: 0.7 },
]

const B = (id: string, vendorId: string, issueDate: string, termsDays: number, net: number, status: Bill['status'] = 'open'): Bill => ({
  id,
  vendorId,
  issueDate,
  dueDate: addDays(issueDate, termsDays),
  net: E(net),
  vat: E(net * 0.14),
  currency: 'EGP',
  status,
})

const bills: Bill[] = [
  B('B-7710', 'v-free', '2025-11-20', 21, 96_000, 'paid'),
  B('B-7712', 'v-studio', '2025-11-22', 30, 210_000),
  B('B-7713', 'v-free', '2025-11-30', 21, 118_000),
  B('B-7714', 'v-print', '2025-12-02', 30, 86_000),
  B('B-7715', 'v-free', '2025-12-10', 21, 104_000),
  B('B-7716', 'v-studio', '2025-12-15', 30, 245_000),
  B('B-7717', 'v-free', '2025-12-28', 21, 112_000),
  B('B-7718', 'v-print', '2026-01-05', 30, 64_000),
  B('B-7719', 'v-free', '2026-01-08', 21, 98_000),
  B('B-7720', 'v-events', '2025-12-30', 30, 380_000),
  B('B-7721', 'v-studio', '2026-01-20', 30, 190_000),
  B('B-7722', 'v-free', '2026-01-25', 21, 108_000),
  B('B-7723', 'v-free', '2026-02-10', 21, 102_000),
]

const recurring: RecurringItem[] = [
  { id: 'r-rent', vendorId: 'v-landlord', labelKey: 'rec.rent', amount: E(720_000), vat: 0, currency: 'EGP', cadence: 'quarterly', dayOfMonth: 28, months: [1, 4, 7, 10] },
  { id: 'r-adobe', vendorId: 'v-adobe', labelKey: 'rec.adobe', amount: U(1_650), vat: 0, currency: 'USD', cadence: 'monthly', dayOfMonth: 5 },
  { id: 'r-figma', vendorId: 'v-figma', labelKey: 'rec.figma', amount: U(900), vat: 0, currency: 'USD', cadence: 'monthly', dayOfMonth: 10 },
  { id: 'r-aws', vendorId: 'v-aws', labelKey: 'rec.aws', amount: U(1_400), vat: 0, currency: 'USD', cadence: 'monthly', dayOfMonth: 3 },
  { id: 'r-google', vendorId: 'v-google', labelKey: 'rec.google', amount: U(520), vat: 0, currency: 'USD', cadence: 'monthly', dayOfMonth: 1 },
  { id: 'r-monday', vendorId: 'v-monday', labelKey: 'rec.monday', amount: U(380), vat: 0, currency: 'USD', cadence: 'monthly', dayOfMonth: 12 },
  { id: 'r-maxon', vendorId: 'v-maxon', labelKey: 'rec.maxon', amount: U(6_800), vat: 0, currency: 'USD', cadence: 'annual', dayOfMonth: 20, months: [1] },
  { id: 'r-te', vendorId: 'v-te', labelKey: 'rec.telecom', amount: E(65_000), vat: E(9_100), currency: 'EGP', cadence: 'monthly', dayOfMonth: 20 },
  { id: 'r-clean', vendorId: 'v-clean', labelKey: 'rec.cleaning', amount: E(38_000), vat: E(5_320), currency: 'EGP', cadence: 'monthly', dayOfMonth: 5 },
  { id: 'r-lease', vendorId: 'v-lease', labelKey: 'rec.lease', amount: E(72_000), vat: E(10_080), currency: 'EGP', cadence: 'monthly', dayOfMonth: 8 },
  { id: 'r-ins', vendorId: 'v-allianz', labelKey: 'rec.insurance', amount: E(85_000), vat: 0, currency: 'EGP', cadence: 'quarterly', dayOfMonth: 10, months: [1, 4, 7, 10] },
]

const staff: [string, string, string, Employee['dept'], number][] = [
  ['Mariam Adel', 'مريم عادل', 'Managing Director', 'strategy', 165_000],
  ['Omar Farouk', 'عمر فاروق', 'Finance Lead', 'accounts', 120_000],
  ['Youssef Nabil', 'يوسف نبيل', 'Operations Lead', 'ops', 95_000],
  ['Laila Hassan', 'ليلى حسن', 'Creative Director', 'creative', 140_000],
  ['Karim Mostafa', 'كريم مصطفى', 'Head of Technology', 'tech', 135_000],
  ['Nour El-Sherif', 'نور الشريف', 'Strategy Director', 'strategy', 110_000],
  ['Hana Samir', 'هنا سمير', 'Senior Art Director', 'creative', 88_000],
  ['Ahmed Tarek', 'أحمد طارق', 'Senior Art Director', 'creative', 86_000],
  ['Salma Ibrahim', 'سلمى إبراهيم', 'Copy Lead (AR/EN)', 'creative', 78_000],
  ['Mostafa Gamal', 'مصطفى جمال', 'Motion Designer', 'creative', 62_000],
  ['Dina Khaled', 'دينا خالد', 'Designer', 'creative', 52_000],
  ['Ziad Ashraf', 'زياد أشرف', 'Designer', 'creative', 48_000],
  ['Rana Fathy', 'رنا فتحي', 'Illustrator', 'creative', 50_000],
  ['Mahmoud Said', 'محمود سعيد', 'Video Editor', 'creative', 54_000],
  ['Yasmin Lotfy', 'ياسمين لطفي', 'Junior Designer', 'creative', 36_000],
  ['Tamer Hosny', 'تامر حسني', 'Photographer', 'creative', 56_000],
  ['Aya Mahmoud', 'آية محمود', 'Senior Developer', 'tech', 92_000],
  ['Hassan Ali', 'حسن علي', 'Frontend Developer', 'tech', 68_000],
  ['Mona Zaki', 'منى زكي', 'Frontend Developer', 'tech', 64_000],
  ['Sherif Wael', 'شريف وائل', 'Backend Developer', 'tech', 70_000],
  ['Farida Osman', 'فريدة عثمان', 'QA Engineer', 'tech', 46_000],
  ['Adham Nasser', 'أدهم ناصر', 'UX Designer', 'tech', 66_000],
  ['Reem Magdy', 'ريم مجدي', 'Account Director', 'strategy', 84_000],
  ['Khaled Fouad', 'خالد فؤاد', 'Account Manager', 'strategy', 58_000],
  ['Nadine Wahba', 'نادين وهبة', 'Account Executive', 'accounts', 40_000],
  ['Bassem Youssef', 'باسم يوسف', 'Accountant', 'accounts', 42_000],
  ['Engy Ramzy', 'إنجي رمزي', 'Office Manager', 'ops', 34_000],
  ['Wael Kamal', 'وائل كمال', 'Producer', 'creative', 60_000],
]

const PAYROLL_SCALE = 1_900_000 / staff.reduce((s, r) => s + r[4], 0)

const employees: Employee[] = staff.map(([name, nameAr, role, dept, gross], i) => ({
  id: `e-${String(i + 1).padStart(2, '0')}`,
  name,
  nameAr,
  role,
  dept,
  // scaled so the monthly gross payroll lands at ~EGP 1.9M
  monthlyGross: E(Math.round((gross * PAYROLL_SCALE) / 500) * 500),
  startDate: '2024-01-01',
}))

function fxPath(): FxRate[] {
  // USD/EGP forward path: gentle depreciation
  const pts: FxRate[] = []
  const start = toDay('2025-12-01')
  for (let i = 0; i <= 13; i++) {
    const d = addDays('2025-12-01', i * 30)
    pts.push({ date: d, usdEgp: Math.round((47.6 + i * 0.38 + (toDay(d) - start) * 0) * 100) / 100 })
  }
  return pts
}

function history(): HistoryWeek[] {
  const rng = mulberry32(20251214)
  const out: HistoryWeek[] = []
  let actual = E(3_150_000)
  for (let i = 26; i >= 1; i--) {
    const weekStart = addDays(AS_OF, -7 * i)
    const inflow = E(720_000 + rng() * 900_000)
    const outflow = E(680_000 + rng() * 880_000)
    const prev = actual
    actual = prev + inflow - outflow
    actual = Math.min(E(4_400_000), Math.max(E(2_300_000), actual))
    // forecast error shrinks as the model learns (bias ~ +2% early, ~0 late)
    const bias = 0.03 * (i / 26)
    const err = normal(rng) * 0.045 * (0.5 + i / 52)
    const forecast = Math.round(actual * (1 + bias + err))
    const spread = Math.abs(forecast) * (0.06 + 0.04 * (i / 26))
    out.push({ weekStart, forecastClosing: forecast, actualClosing: Math.round(actual), p10: Math.round(forecast - spread), p90: Math.round(forecast + spread), inflow, outflow })
  }
  return out
}

export function buildSeed(): Dataset {
  return {
    entity: {
      id: 'nile-ink',
      name: 'Nile & Ink Studio',
      nameAr: 'استوديو النيل والحبر',
      city: 'Cairo',
      cityAr: 'القاهرة',
      sector: 'Creative & digital agency',
      currency: 'EGP',
      staff: 28,
      asOf: AS_OF,
    },
    accounts: [
      { id: 'a-cib', name: 'CIB · Operating', nameAr: 'البنك التجاري الدولي · التشغيل', kind: 'bank', currency: 'EGP', balance: E(2_005_000) },
      { id: 'a-nbe', name: 'NBE · Payroll', nameAr: 'البنك الأهلي · الرواتب', kind: 'bank', currency: 'EGP', balance: E(640_000) },
      { id: 'a-bm-usd', name: 'Banque Misr · USD', nameAr: 'بنك مصر · دولار', kind: 'bank', currency: 'USD', balance: U(4_200) },
      { id: 'a-petty', name: 'Petty cash', nameAr: 'النثرية', kind: 'cash', currency: 'EGP', balance: E(35_000) },
    ],
    clients,
    vendors,
    employees,
    plannedHires: [
      { id: 'h-motion', role: 'Senior Motion Designer', dept: 'creative', monthlyGross: E(85_000), startDate: '2026-01-01' },
      { id: 'h-lead', role: 'Lead Developer', dept: 'tech', monthlyGross: E(110_000), startDate: '2026-02-01' },
    ],
    invoices: [...retainerInvoices(), ...projectInvoices],
    bills,
    recurring,
    taxes: [
      { id: 'T-VAT-2025-11', kind: 'vat', period: '2025-11', dueDate: '2025-12-31', amount: E(318_400) },
      { id: 'T-SI-2025-11', kind: 'payroll_si', period: '2025-11', dueDate: '2025-12-15', amount: E(570_000) },
    ],
    fx: fxPath(),
    fxVol: 0.14,
    pipeline: [
      { id: 'd-ezz', name: 'Ezz Steel · corporate site', nameAr: 'حديد عز · الموقع المؤسسي', kind: 'project', currency: 'EGP', monthlyValue: E(350_000), months: 3, probability: 0.5, expectedStart: '2026-02-01' },
      { id: 'd-tanta', name: 'Tanta Motors · always-on social', nameAr: 'طنطا موتورز · سوشيال', kind: 'retainer', currency: 'EGP', monthlyValue: E(150_000), months: 6, probability: 0.6, expectedStart: '2026-01-15' },
      { id: 'd-gulfair', name: 'Gulf hospitality group · retainer', nameAr: 'مجموعة ضيافة خليجية · عقد شهري', kind: 'retainer', currency: 'USD', monthlyValue: U(6_000), months: 12, probability: 0.35, expectedStart: '2026-03-01' },
    ],
    history: history(),
    policy: {
      minCash: E(1_500_000),
      vatRate: 0.14,
      employerSiRate: 0.12,
      withholdingRate: 0.18,
      payrollDay: 25,
      vatDueRule: 'end_of_next_month',
      siDueDay: 15,
      approvalRules: [
        { maxAmount: E(100_000), roles: [] },
        { maxAmount: E(1_000_000), roles: ['cfo'] },
        { maxAmount: null, roles: ['cfo', 'ceo'] },
      ],
      payrollCoverageTarget: 1.5,
      concentrationLimit: 0.3,
    },
    personas: [
      { id: 'p-mariam', name: 'Mariam Adel', nameAr: 'مريم عادل', role: 'ceo' },
      { id: 'p-omar', name: 'Omar Farouk', nameAr: 'عمر فاروق', role: 'cfo' },
      { id: 'p-youssef', name: 'Youssef Nabil', nameAr: 'يوسف نبيل', role: 'ops' },
    ],
  }
}
