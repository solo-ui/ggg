import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  auth, 
  db, 
  signInWithGoogle, 
  logout, 
  onSnapshot, 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  query, 
  where, 
  orderBy,
  handleFirestoreError,
  OperationType
} from './firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { 
  LayoutDashboard, 
  Briefcase, 
  Calculator, 
  Settings as SettingsIcon, 
  LogOut, 
  Plus, 
  Printer, 
  Save, 
  RefreshCw,
  Trash2,
  ChevronRight,
  User as UserIcon,
  Phone,
  Mail,
  MapPin,
  PlusCircle,
  FileText,
  Check,
  X,
  Menu,
  Users,
  Truck,
  ShoppingCart,
  BarChart3,
  Home,
  CreditCard,
  Receipt,
  List,
  Database
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from './lib/utils';
import { Client, Project, CatalogItem, Settings, PricingResult, PricingLine, WindowItem, Supplier, Payment, Invoice, ExtraWork } from './types';
import { GoogleGenAI } from "@google/genai";

const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

// --- Constants ---
const VAT = 0.24;
const CONFIRM = "9879";
const KERF = 0.005;
const BAR_LENGTH = 6;

function optimizeCuts(cuts: { length: number }[]) {
  const sorted = [...cuts].sort((a, b) => b.length - a.length);
  const bars: { cuts: { length: number }[], remaining: number }[] = [];
  sorted.forEach(cut => {
    const needed = cut.length + KERF;
    let placed = false;
    for (let bar of bars) {
      if (bar.remaining >= needed) {
        bar.cuts.push(cut);
        bar.remaining -= needed;
        placed = true;
        break;
      }
    }
    if (!placed) {
      bars.push({ cuts: [cut], remaining: BAR_LENGTH - needed });
    }
  });
  return { bars: bars.length, waste: bars.reduce((s, b) => s + b.remaining, 0) };
}

const TYPOLOGIES: Record<string, string[]> = {
  "ΑΝΟΙΓΟΜΕΝΟ": ["ΜΟΝΟΦΥΛΛΟ", "ΜΟΝΟΦΥΛΛΟ ΜΕ ΤΑΦ", "ΔΙΦΥΛΛΟ", "ΔΙΦΥΛΛΟ ΜΕ ΤΑΦ", "ΦΕΓΓΙΤΗΣ", "ΤΡΙΦΥΛΛΟ", "ΤΕΤΡΑΦΥΛΛΟ"],
  "ΣΥΡΟΜΕΝΟ": ["ΔΙΦΥΛΛΟ ΕΠΑΛΛΗΛΟ", "ΔΙΦΥΛΛΟ ΕΠΑΛΛΗΛΟ ΜΕ ΣΙΤΑ", "ΤΡΙΦΥΛΛΟ ΕΠΑΛΛΗΛΟ", "ΤΕΤΡΑΦΥΛΛΟ ΑΝΤΙΚΡΙΣΤΟ", "ΜΟΝΟΦΥΛΛΟ ΧΩΝΕΥΤΟ ΤΖ", "ΔΙΦΥΛΛΟ ΧΩΝΕΥΤΟ ΤΖ"],
  "ΠΟΡΤΑ": ["ΠΟΡΤΑ ΜΟΝΟΦΥΛΛΗ", "ΠΟΡΤΑ ΜΟΝΟΦΥΛΛΗ ΜΕ ΦΕΓΓΙΤΗ", "ΠΟΡΤΑ ΜΟΝΟΦΥΛΛΗ ΜΕ ΤΖΑΜΙ", "ΠΟΡΤΑ ΔΙΦΥΛΛΗ", "ΠΟΡΤΑ ΜΕ ΣΤΑΘΕΡΟ ΑΡ", "ΠΟΡΤΑ ΜΕ ΣΤΑΘΕΡΟ ΔΕΞ"],
  "ΣΤΑΘΕΡΟ": ["ΣΤΑΘΕΡΟ"],
  "ΑΝΑΣΥΡΟΜΕΝΟ": ["ΑΝΑΣΥΡΟΜΕΝΟ ΜΟΝΟΦΥΛΛΟ", "ΑΝΑΣΥΡΟΜΕΝΟ ΔΙΦΥΛΛΟ"],
  "ΠΤΥΣΣΟΜΕΝΟ": ["ΠΤΥΣΣΟΜΕΝΟ 3 ΦΥΛΛΩΝ", "ΠΤΥΣΣΟΜΕΝΟ 4 ΦΥΛΛΩΝ"],
};
const SERIES = ["EOS60", "ESS34", "ESS47", "S77", "E600", "W72"];
const GLASSES = ["4+16+4", "4+12+4", "6+16+4 Low-E", "6+16+6 Low-E", "Μονός 6mm", "Triplex 4+4"];
const COLORS = ["Λευκό RAL9016", "Ανθρακί RAL7016", "Μαύρο RAL9005", "Χρυσό Ανοδίωση", "Ασημί Ανοδίωση", "Bronze Ανοδίωση"];
const ROLO = ["—", "Επικαθήμενο", "Επικαθήμενο Thermo", "Εξωτερικό"];
const KANALI = ["—", "Απλό", "Φτερό 8", "Φτερό 10", "Φτερό 12", "Φτερό 14"];
const MOTOR = ["—", "Αριστερά", "Δεξιά", "Χειροκίνητο"];
const ANOIGMA = ["—", "Αριστερά", "Δεξιά"];
const PREBAZI = [
  { v: "none", l: "Κανένα" }, { v: "top", l: "Επάνω" }, { v: "bottom", l: "Κάτω" },
  { v: "left", l: "Αριστερά" }, { v: "right", l: "Δεξιά" }, { v: "top-left", l: "Επάνω+Αρ" },
  { v: "top-right", l: "Επάνω+Δεξ" }, { v: "bottom-left", l: "Κάτω+Αρ" },
  { v: "bottom-right", l: "Κάτω+Δεξ" }, { v: "all", l: "Παντού" }
];

const STATUS_LABEL: Record<string, string> = { 
  premeasure: "Προμέτρηση", 
  analysis: "Ανάλυση", 
  offer: "Προσφορά", 
  order: "Παραγγελία", 
  production: "Παραγωγή", 
  completed: "Ολοκλήρωση" 
};

const STATUS_COLOR: Record<string, string> = { 
  premeasure: "#5b8fc9", 
  analysis: "#c9a84c", 
  offer: "#c17f4e", 
  order: "#4caf82", 
  production: "#7a9e6e", 
  completed: "#666b72" 
};

const ORDER_STATUS: Record<string, string> = { 
  pending: "Εκκρεμής", 
  sent: "Σταλμένη", 
  received: "Παραδόθηκε", 
  cancelled: "Ακυρωμένη" 
};

const ORDER_STATUS_COLOR: Record<string, string> = { 
  pending: "#c9a84c", 
  sent: "#5b8fc9", 
  received: "#4caf82", 
  cancelled: "#666b72" 
};

// --- Helpers ---
const eur = (n: number) => new Intl.NumberFormat('el-GR', { style: 'currency', currency: 'EUR' }).format(n || 0);

const calculatePricing = (project: Project, catalog: CatalogItem[]): PricingResult => {
  if (!project) return { costTotal: 0, subtotal: 0, vat: 0, total: 0, profit: 0, lines: [] };
  
  const { windows = [] } = project;
  const agreement = project.agreement || { net: 0, vatPct: 24 };
  const markupMultiplier = 1 + (Number(agreement.net) ? 0 : 0.3); // Default 30% if no agreement net
  
  let costTotal = 0;
  const lines: PricingLine[] = windows.map(win => {
    const cat = catalog.find(c => c.type === win.type && c.series === win.series) || { pricePerSqm: 100, laborPerSqm: 50 };
    const w = Number(win.width) || 0;
    const h = Number(win.height) || 0;
    const area = (w / 1000) * (h / 1000);
    
    const materials = cat.pricePerSqm * area;
    const labor = cat.laborPerSqm * area;
    const transportLine = 0;
    const cost = materials + labor + transportLine;
    const clientPrice = cost * markupMultiplier;
    
    costTotal += cost;
    
    return {
      ...win,
      pricing: {
        materials,
        labor,
        transport: transportLine,
        cost,
        clientPrice
      }
    };
  });

  const subtotal = lines.reduce((acc, l) => acc + l.pricing.clientPrice, 0);
  const vat = subtotal * VAT;
  const total = subtotal + vat;
  const profit = subtotal - costTotal;

  return {
    costTotal,
    subtotal,
    vat,
    total,
    profit,
    lines
  };
};

// --- Components ---

const Sidebar = ({ activePage, setPage, user }: { activePage: string, setPage: (p: string) => void, user: User | null }) => {
  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'CORE' },
    { id: 'projects', label: 'Έργα', icon: Briefcase, group: 'CORE' },
    { id: 'clients', label: 'Πελάτες', icon: UserIcon, group: 'CORE' },
    { id: 'suppliers', label: 'Προμηθευτές', icon: Truck, group: 'CORE' },
    { id: 'pricing', label: 'Workspace', icon: Calculator, group: 'CORE' },
    { id: 'allorders', label: 'Παραγγελίες', icon: ShoppingCart, group: 'CORE' },
    { id: 'dbadmin', label: 'Database / Admin', icon: Database, group: 'ADMIN' },
    { id: 'settings', label: 'Ρυθμίσεις', icon: SettingsIcon, group: 'ADMIN' },
  ];

  return (
    <aside className="w-64 bg-[#2d3239] border-right border-[#3e454f] flex flex-col shrink-0 h-screen sticky top-0">
      <div className="p-6 border-b border-[#3e454f]">
        <div className="text-xl font-extrabold tracking-tight text-[#e8e4de]">
          Flow<span className="text-[#c17f4e]">OS</span>
        </div>
        <div className="text-[11px] text-[#9a9590] mt-1 uppercase tracking-wider font-bold">Auto Bootstrap Build</div>
      </div>

      <nav className="flex-1 overflow-y-auto py-4">
        {['CORE', 'ADMIN'].map(group => (
          <div key={group}>
            <div className="text-[10px] text-[#666b72] px-6 py-2 tracking-widest font-bold uppercase">{group}</div>
            {navItems.filter(item => item.group === group).map(item => (
              <button
                key={item.id}
                onClick={() => setPage(item.id)}
                className={cn(
                  "w-full flex items-center gap-3 px-6 py-3 text-sm font-medium transition-colors",
                  activePage === item.id 
                    ? "bg-[#c17f4e22] text-[#c17f4e] border-r-2 border-[#c17f4e]" 
                    : "text-[#9a9590] hover:bg-[#333a42] hover:text-[#e8e4de]"
                )}
              >
                <item.icon size={18} />
                {item.label}
              </button>
            ))}
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-[#3e454f] bg-[#22262d]">
        {user && (
          <div className="flex items-center gap-3 mb-4 p-2 rounded-lg bg-[#333a42]">
            <img src={user.photoURL || ''} alt="" className="w-8 h-8 rounded-full border border-[#3e454f]" referrerPolicy="no-referrer" />
            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold text-[#e8e4de] truncate">{user.displayName}</div>
              <div className="text-[10px] text-[#9a9590] truncate">{user.email}</div>
            </div>
          </div>
        )}
        <button 
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-[#c06060] hover:bg-[#c0606011] rounded-lg transition-colors border border-[#c0606033]"
        >
          <LogOut size={14} />
          Αποσύνδεση
        </button>
      </div>
    </aside>
  );
};

const Card = ({ title, children, className, actions }: { title?: string, children: React.ReactNode, className?: string, actions?: React.ReactNode }) => (
  <div className={cn("bg-[#333a42] border border-[#3e454f] rounded-2xl p-6 mb-4 shadow-xl", className)}>
    {(title || actions) && (
      <div className="flex justify-between items-center mb-6">
        {title && <h3 className="text-lg font-bold text-[#e8e4de] tracking-tight">{title}</h3>}
        {actions && <div className="flex gap-2">{actions}</div>}
      </div>
    )}
    {children}
  </div>
);

const MiniCard = ({ label, value, icon: Icon, colorClass = "text-[#e8e4de]" }: { label: string, value: string | number, icon?: any, colorClass?: string }) => (
  <div className="bg-[#2d3239] border border-[#3e454f] rounded-xl p-4 shadow-lg">
    <div className="flex justify-between items-start mb-2">
      <div className="text-[10px] text-[#9a9590] uppercase tracking-widest font-bold">{label}</div>
      {Icon && <Icon size={14} className="text-[#666b72]" />}
    </div>
    <div className={cn("text-2xl font-black tracking-tighter", colorClass)}>{value}</div>
  </div>
);

const Button = ({ children, variant = "primary", className, ...props }: any) => {
  const variants: any = {
    primary: "bg-[#c17f4e] hover:bg-[#d4946a] text-white shadow-lg shadow-[#c17f4e33]",
    secondary: "bg-[#3e454f] hover:bg-[#4a525d] text-[#e8e4de]",
    success: "bg-[#4caf82] hover:bg-[#5dbb91] text-white shadow-lg shadow-[#4caf8233]",
    danger: "bg-[#c06060] hover:bg-[#d17171] text-white shadow-lg shadow-[#c0606033]",
    ghost: "bg-transparent hover:bg-[#3e454f] text-[#9a9590] hover:text-[#e8e4de]"
  };

  return (
    <button 
      className={cn(
        "px-5 py-2.5 rounded-xl text-sm font-bold transition-all active:scale-95 disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2",
        variants[variant],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
};

const Input = ({ label, ...props }: any) => (
  <div className="mb-4">
    {label && <label className="block text-[11px] text-[#9a9590] uppercase tracking-wider font-bold mb-2 ml-1">{label}</label>}
    <input 
      className="w-full bg-[#22262d] border border-[#3e454f] rounded-xl px-4 py-2.5 text-sm text-[#e8e4de] outline-none focus:border-[#c17f4e] transition-colors placeholder:text-[#666b72]"
      {...props}
    />
  </div>
);

const Select = ({ label, children, ...props }: any) => (
  <div className="mb-4">
    {label && <label className="block text-[11px] text-[#9a9590] uppercase tracking-wider font-bold mb-2 ml-1">{label}</label>}
    <select 
      className="w-full bg-[#22262d] border border-[#3e454f] rounded-xl px-4 py-2.5 text-sm text-[#e8e4de] outline-none focus:border-[#c17f4e] transition-colors appearance-none"
      {...props}
    >
      {children}
    </select>
  </div>
);

// --- Main App ---

// --- Tab Components ---

const TabPrometrisi = ({ project, onUpdateWindow, onAddWindow, onRemoveWindow }: { 
  project: Project, 
  onUpdateWindow: (id: string, updates: Partial<WindowItem>) => void,
  onAddWindow: () => void,
  onRemoveWindow: (id: string) => void
}) => (
  <Card title="Προμέτρηση Κουφωμάτων" actions={<Button onClick={onAddWindow} size="sm"><Plus size={14} /> Προσθήκη</Button>}>
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="text-[10px] uppercase tracking-widest text-[#666b72] border-b border-[#3e454f]">
            <th className="pb-4">#</th>
            <th className="pb-4">Τύπος</th>
            <th className="pb-4">Σειρά</th>
            <th className="pb-4">Πλάτος</th>
            <th className="pb-4">Ύψος</th>
            <th className="pb-4">Ποσ.</th>
            <th className="pb-4">Τυπολογία</th>
            <th className="pb-4">Τζάμι</th>
            <th className="pb-4">Χρώμα</th>
            <th className="pb-4">Ρολό</th>
            <th className="pb-4">Κανάλι</th>
            <th className="pb-4">Μοτέρ</th>
            <th className="pb-4">Άνοιγμα</th>
            <th className="pb-4">Πρεβάζι</th>
            <th className="pb-4 text-right"></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#3e454f]">
          {project.windows?.map((win, idx) => (
            <tr key={win.id} className="group hover:bg-[#2d3239] transition-colors">
              <td className="py-2 text-[#666b72]">{win.pos || idx + 1}</td>
              <td className="py-2">
                <select 
                  value={win.type} 
                  onChange={(e) => onUpdateWindow(win.id, { type: e.target.value })}
                  className="bg-transparent border-none focus:ring-0 p-0 text-xs font-bold"
                >
                  {Object.keys(TYPOLOGIES).map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </td>
              <td className="py-2">
                <select 
                  value={win.series} 
                  onChange={(e) => onUpdateWindow(win.id, { series: e.target.value })}
                  className="bg-transparent border-none focus:ring-0 p-0 text-xs"
                >
                  {SERIES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </td>
              <td className="py-2"><input type="text" value={win.width} onChange={(e) => onUpdateWindow(win.id, { width: e.target.value })} className="w-12 bg-transparent border-none focus:ring-0 p-0 text-xs font-mono" /></td>
              <td className="py-2"><input type="text" value={win.height} onChange={(e) => onUpdateWindow(win.id, { height: e.target.value })} className="w-12 bg-transparent border-none focus:ring-0 p-0 text-xs font-mono" /></td>
              <td className="py-2"><input type="number" value={win.quantity} onChange={(e) => onUpdateWindow(win.id, { quantity: parseInt(e.target.value) })} className="w-8 bg-transparent border-none focus:ring-0 p-0 text-xs font-mono" /></td>
              <td className="py-2">
                <select 
                  value={win.typology} 
                  onChange={(e) => onUpdateWindow(win.id, { typology: e.target.value })}
                  className="bg-transparent border-none focus:ring-0 p-0 text-xs"
                >
                  {TYPOLOGIES[win.type]?.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </td>
              <td className="py-2">
                <select 
                  value={win.glass} 
                  onChange={(e) => onUpdateWindow(win.id, { glass: e.target.value })}
                  className="bg-transparent border-none focus:ring-0 p-0 text-xs"
                >
                  {GLASSES.map(g => <option key={g} value={g}>{g}</option>)}
                </select>
              </td>
              <td className="py-2">
                <select 
                  value={win.color} 
                  onChange={(e) => onUpdateWindow(win.id, { color: e.target.value })}
                  className="bg-transparent border-none focus:ring-0 p-0 text-xs"
                >
                  {COLORS.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </td>
              <td className="py-2">
                <select 
                  value={win.rolo} 
                  onChange={(e) => onUpdateWindow(win.id, { rolo: e.target.value })}
                  className="bg-transparent border-none focus:ring-0 p-0 text-xs"
                >
                  {ROLO.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              </td>
              <td className="py-2">
                <select 
                  value={win.kanali} 
                  onChange={(e) => onUpdateWindow(win.id, { kanali: e.target.value })}
                  className="bg-transparent border-none focus:ring-0 p-0 text-xs"
                >
                  {KANALI.map(k => <option key={k} value={k}>{k}</option>)}
                </select>
              </td>
              <td className="py-2">
                <select 
                  value={win.motor} 
                  onChange={(e) => onUpdateWindow(win.id, { motor: e.target.value })}
                  className="bg-transparent border-none focus:ring-0 p-0 text-xs"
                >
                  {MOTOR.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </td>
              <td className="py-2">
                <select 
                  value={win.anoigma} 
                  onChange={(e) => onUpdateWindow(win.id, { anoigma: e.target.value })}
                  className="bg-transparent border-none focus:ring-0 p-0 text-xs"
                >
                  {ANOIGMA.map(a => <option key={a} value={a}>{a}</option>)}
                </select>
              </td>
              <td className="py-2">
                <select 
                  value={win.prebazi} 
                  onChange={(e) => onUpdateWindow(win.id, { prebazi: e.target.value })}
                  className="bg-transparent border-none focus:ring-0 p-0 text-xs"
                >
                  {PREBAZI.map(p => <option key={p.v} value={p.v}>{p.l}</option>)}
                </select>
              </td>
              <td className="py-2 text-right">
                <button onClick={() => onRemoveWindow(win.id)} className="p-1 text-[#666b72] hover:text-[#c06060] opacity-0 group-hover:opacity-100 transition-opacity">
                  <Trash2 size={14} />
                </button>
              </td>
            </tr>
          ))}
          {(project.windows?.length || 0) === 0 && (
            <tr>
              <td colSpan={10} className="py-8 text-center text-[#666b72] italic">Δεν υπάρχουν κουφώματα</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  </Card>
);

const TabAnalysis = ({ project, pricing }: { project: Project, pricing: PricingResult | null }) => {
  const [aiLoading, setAiLoading] = useState(false);
  const [aiRes, setAiRes] = useState<any[] | null>(null);

  const runAI = async () => {
    setAiLoading(true);
    setAiRes(null);
    const desc = (project.windows || []).map(w => `Κούφωμα ${w.no}: ${w.type} ${w.series} ${w.typology} ${w.width}x${w.height}`).join("; ");
    try {
      const response = await genAI.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Είσαι ειδικός κατασκευαστής αλουμινίου. Έλεγξε τις παρακάτω κατασκευές για τυχόν προβλήματα διαστάσεων ή τυπολογίας. Επέστρεψε ΜΟΝΟ ένα JSON array με αντικείμενα: {"no": number, "status": "ok"|"warning"|"error", "message": string, "suggestions": string[]}.\n\n${desc}`,
        config: {
          responseMimeType: "application/json"
        }
      });
      const data = JSON.parse(response.text || "[]");
      setAiRes(Array.isArray(data) ? data : (data.checks || []));
    } catch (err) {
      console.error(err);
    }
    setAiLoading(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 flex-1">
          <MiniCard label="Κόστος" value={eur(pricing?.costTotal || 0)} />
          <MiniCard label="Καθαρή Αξία" value={eur(pricing?.subtotal || 0)} />
          <MiniCard label="ΦΠΑ 24%" value={eur(pricing?.vat || 0)} />
          <MiniCard label="Σύνολο" value={eur(pricing?.total || 0)} colorClass="text-[#c17f4e]" />
          <MiniCard label="Κέρδος" value={eur(pricing?.profit || 0)} colorClass="text-[#4caf82]" />
        </div>
        <Button 
          variant="secondary" 
          className="ml-4" 
          onClick={runAI} 
          disabled={aiLoading}
        >
          {aiLoading ? <RefreshCw size={14} className="animate-spin" /> : <BarChart3 size={14} />}
          {aiLoading ? "Έλεγχος..." : "🤖 AI Έλεγχος"}
        </Button>
      </div>

      {aiRes && (
        <Card title="AI Έλεγχος Κατασκευών" className="border-[#c17f4e44]">
          <div className="space-y-3">
            {aiRes.map((r, i) => (
              <div key={i} className="flex items-start gap-3 p-3 bg-[#2d3239] rounded-xl border border-[#3e454f]">
                <div className={cn(
                  "w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5",
                  r.status === 'ok' ? "bg-[#4caf8222] text-[#4caf82]" : 
                  r.status === 'warning' ? "bg-[#c9a84c22] text-[#c9a84c]" : "bg-[#c0606022] text-[#c06060]"
                )}>
                  {r.status === 'ok' ? <Check size={12} /> : <X size={12} />}
                </div>
                <div>
                  <div className="text-sm font-bold">Κούφωμα {r.no}</div>
                  <div className="text-xs text-[#9a9590]">{r.message}</div>
                  {r.suggestions?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {r.suggestions.map((s: string, j: number) => (
                        <span key={j} className="text-[10px] bg-[#3e454f] text-[#e8e4de] px-2 py-0.5 rounded-full">{s}</span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card title="Ανάλυση Κόστους & Τιμολόγησης">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="text-[10px] uppercase tracking-widest text-[#666b72] border-b border-[#3e454f]">
              <th className="pb-4">#</th>
              <th className="pb-4">Περιγραφή</th>
              <th className="pb-4">Υλικά</th>
              <th className="pb-4">Εργασία</th>
              <th className="pb-4">Κόστος</th>
              <th className="pb-4 text-right">Τιμή Πελάτη</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#3e454f]">
            {pricing?.lines?.map((line, idx) => (
              <tr key={line.id} className="hover:bg-[#2d3239] transition-colors">
                <td className="py-3 text-[#666b72]">{line.pos || idx + 1}</td>
                <td className="py-3">
                  <div className="font-bold">{line.type} {line.typology}</div>
                  <div className="text-[10px] text-[#9a9590]">{line.series} | {line.width}x{line.height}</div>
                </td>
                <td className="py-3">{eur(line.pricing.materials)}</td>
                <td className="py-3">{eur(line.pricing.labor)}</td>
                <td className="py-3 font-bold">{eur(line.pricing.cost)}</td>
                <td className="py-3 text-right font-black text-[#c17f4e]">{eur(line.pricing.clientPrice)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  </div>
  );
};

const TabOffer = ({ project, pricing, settings, client, onUpdateProject }: { project: Project, pricing: PricingResult | null, settings: Settings | null, client: Client | undefined, onUpdateProject: (u: Partial<Project>) => void }) => {
  const [markup, setMarkup] = useState(30);
  
  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    
    const html = `
      <html>
        <head>
          <title>Προσφορά ${project.code}</title>
          <style>
            body { font-family: 'DejaVu Sans', sans-serif; padding: 40px; color: #333; }
            .header { display: flex; justify-content: space-between; border-bottom: 2px solid #000; padding-bottom: 20px; margin-bottom: 40px; }
            .logo { font-size: 24px; font-weight: 900; }
            .details { display: grid; grid-cols: 2; gap: 40px; margin-bottom: 40px; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 40px; }
            th { text-align: left; border-bottom: 2px solid #000; padding: 10px 5px; font-size: 12px; text-transform: uppercase; }
            td { padding: 10px 5px; border-bottom: 1px solid #eee; font-size: 13px; }
            .totals { display: flex; flex-direction: column; align-items: flex-end; }
            .total-row { display: flex; justify-content: space-between; width: 250px; margin-bottom: 5px; }
            .grand-total { font-size: 20px; font-weight: 900; border-top: 2px solid #000; padding-top: 10px; margin-top: 10px; }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <div class="logo">FlowOS</div>
              <div>${settings?.company_name}</div>
            </div>
            <div style="text-align: right">
              <div style="font-size: 18px; font-weight: bold">ΠΡΟΣΦΟΡΑ ΚΟΥΦΩΜΑΤΩΝ</div>
              <div>Κωδικός: ${project.code}</div>
              <div>Ημερομηνία: ${new Date().toLocaleDateString('el-GR')}</div>
            </div>
          </div>
          
          <div style="display: flex; justify-content: space-between; margin-bottom: 40px">
            <div>
              <div style="font-size: 10px; font-weight: bold; color: #999; text-transform: uppercase">Πελάτης</div>
              <div style="font-weight: bold">${client?.name}</div>
              <div>${client?.address}, ${client?.city}</div>
              <div>Τηλ: ${client?.phone}</div>
            </div>
            <div style="text-align: right">
              <div style="font-size: 10px; font-weight: bold; color: #999; text-transform: uppercase">Έργο</div>
              <div style="font-weight: bold">${project.title}</div>
              <div>${project.address}</div>
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Περιγραφή</th>
                <th>Σειρά</th>
                <th>Διαστάσεις</th>
                <th>Ποσ.</th>
                <th style="text-align: right">Σύνολο</th>
              </tr>
            </thead>
            <tbody>
              ${pricing?.lines?.map((l, i) => `
                <tr>
                  <td>${l.pos || i + 1}</td>
                  <td><b>${l.type} ${l.typology}</b></td>
                  <td>${l.series}</td>
                  <td>${l.width}x${l.height}</td>
                  <td>${l.quantity}</td>
                  <td style="text-align: right"><b>${eur(l.pricing.clientPrice)}</b></td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          <div class="totals">
            <div class="total-row"><span>Καθαρή Αξία:</span> <span>${eur(pricing?.subtotal || 0)}</span></div>
            <div class="total-row"><span>ΦΠΑ 24%:</span> <span>${eur(pricing?.vat || 0)}</span></div>
            <div class="total-row grand-total"><span>ΣΥΝΟΛΟ:</span> <span>${eur(pricing?.total || 0)}</span></div>
          </div>
        </body>
      </html>
    `;
    
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.print();
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div className="flex gap-4">
          <div className="bg-[#2d3239] border border-[#3e454f] rounded-xl px-4 py-2 flex items-center gap-3">
            <span className="text-[10px] font-bold text-[#9a9590] uppercase tracking-widest">Markup %</span>
            <input 
              type="number" 
              value={markup} 
              onChange={e => setMarkup(Number(e.target.value))} 
              className="w-12 bg-transparent border-none focus:ring-0 p-0 text-sm font-black text-[#c17f4e]"
            />
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={handlePrint}><Printer size={14} /> Εκτύπωση PDF</Button>
          <Button variant="primary"><Mail size={14} /> Αποστολή Email</Button>
        </div>
      </div>

      <Card title="Προεπισκόπηση Προσφοράς">
        <div className="bg-white text-black p-10 rounded-lg shadow-inner max-w-4xl mx-auto font-serif overflow-hidden">
      <div className="flex justify-between border-b-2 border-black pb-6 mb-8">
        <div>
          <div className="text-3xl font-black tracking-tighter">Flow<span className="text-[#c17f4e]">OS</span></div>
          <div className="text-[10px] uppercase tracking-widest font-bold mt-1">Window Systems Management</div>
        </div>
        <div className="text-right">
          <div className="text-xl font-bold uppercase">Προσφορά Κουφωμάτων</div>
          <div className="text-sm text-gray-600">Κωδικός: {project.code}</div>
          <div className="text-sm text-gray-600">Ημερομηνία: {new Date().toLocaleDateString('el-GR')}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-12 mb-10">
        <div>
          <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Στοιχεία Πελάτη</div>
          <div className="font-bold text-lg">{client?.name || '—'}</div>
          <div className="text-sm text-gray-600">{client?.address || '—'}, {client?.city || ''}</div>
          <div className="text-sm text-gray-600">Τηλ: {client?.phone || '—'}</div>
        </div>
        <div className="text-right">
          <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Στοιχεία Εταιρείας</div>
          <div className="font-bold text-lg">{settings?.company_name || '—'}</div>
          <div className="text-sm text-gray-600">{settings?.company_address || '—'}</div>
          <div className="text-sm text-gray-600">Τηλ: {settings?.company_phone || '—'}</div>
          <div className="text-sm text-gray-600">{settings?.company_email || '—'}</div>
        </div>
      </div>

      <table className="w-full mb-10 text-sm">
        <thead>
          <tr className="border-b-2 border-black text-left">
            <th className="py-2">#</th>
            <th className="py-2">Περιγραφή Κουφώματος</th>
            <th className="py-2">Σειρά</th>
            <th className="py-2">Διαστάσεις</th>
            <th className="py-2">Ποσ.</th>
            <th className="py-2 text-right">Σύνολο</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200">
          {pricing?.lines?.map((l, i) => (
            <tr key={l.id}>
              <td className="py-3">{l.pos || i + 1}</td>
              <td className="py-3 font-bold">{l.type} {l.typology}</td>
              <td className="py-3">{l.series}</td>
              <td className="py-3 font-mono">{l.width}x{l.height}</td>
              <td className="py-3">{l.quantity}</td>
              <td className="py-3 text-right font-bold">{eur(l.pricing.clientPrice)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex justify-end">
        <div className="w-64 space-y-2">
          <div className="flex justify-between text-sm">
            <span>Καθαρή Αξία:</span>
            <span>{eur(pricing?.subtotal || 0)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span>ΦΠΑ 24%:</span>
            <span>{eur(pricing?.vat || 0)}</span>
          </div>
          <div className="flex justify-between text-xl font-black border-t-2 border-black pt-2">
            <span>ΣΥΝΟΛΟ:</span>
            <span>{eur(pricing?.total || 0)}</span>
          </div>
        </div>
      </div>
    </div>
  </Card>
</div>
);
};

const TabOrders = ({ project, suppliers, onUpdateProject }: { project: Project, suppliers: Supplier[], onUpdateProject: (u: Partial<Project>) => void }) => {
  const [active, setActive] = useState("profiles");
  const [selSup, setSelSup] = useState<Record<string, string>>({});
  const wins = project.windows || [];
  const orders = project.orders || [];
  
  const nextOrderCode = (type: string) => {
    const year = new Date().getFullYear();
    const projectNum = project.code?.split("-")[2] || "001";
    const suffix = ({ profiles: "P", glass: "G", rola: "R", accessories: "E" } as any)[type] || "X";
    return `PAR-${year}-${projectNum}-${suffix}`;
  };
  
  const profileRows = wins.flatMap(w => [
    { prof: w.kasaCode, type: "Κάσα Οριζ.", len: (Number(w.width) / 1000 || 0).toFixed(3), qty: 2, win: w.no },
    { prof: w.kasaCode, type: "Κάσα Κατ.", len: (Number(w.height) / 1000 || 0).toFixed(3), qty: 2, win: w.no },
    { prof: w.fyloCode, type: "Φύλλο Οριζ.", len: ((Number(w.width) - 40) / 1000 || 0).toFixed(3), qty: 2, win: w.no },
    { prof: w.fyloCode, type: "Φύλλο Κατ.", len: ((Number(w.height) - 40) / 1000 || 0).toFixed(3), qty: 2, win: w.no },
  ]);
  
  const glassRows = wins.map(w => {
    const h = Number(w.height) || 0;
    const wi = Number(w.width) || 0;
    const leaves = w.typology?.includes("ΤΡΙΦΥΛΛΟ") ? 3 : w.typology?.includes("ΔΙΦΥΛΛΟ") ? 2 : 1;
    return { spec: w.glass, w: ((wi / leaves - 20) / 1000 || 0).toFixed(3), h: ((h - 20) / 1000 || 0).toFixed(3), qty: leaves, win: w.no };
  });
  
  const ORDERS: any = {
    profiles: { label: "Προφίλ", icon: Truck, color: "#5b8fc9", rows: profileRows, cols: ["Κ.", "Προφίλ", "Τύπος", "m", "Τεμ."], row: (r: any) => [r.win, r.prof, r.type, r.len, r.qty] },
    glass: { label: "Τζάμια", icon: BarChart3, rows: glassRows, cols: ["Κ.", "Υάλωση", "Πλάτος", "Ύψος", "Τεμ."], row: (r: any) => [r.win, r.spec, r.w, r.h, r.qty] },
    rola: { label: "Ρολά", icon: RefreshCw, rows: [], cols: [], row: (r: any) => [] },
    accessories: { label: "Εξαρτήματα", icon: SettingsIcon, rows: [], cols: [], row: (r: any) => [] },
  };
  
  const o = ORDERS[active];
  const supType = ({ profiles: "Προφίλ", glass: "Τζάμια", rola: "Ρολά", accessories: "Εξαρτήματα" } as any)[active];
  const filtSup = suppliers.filter(s => s.type === supType);
  const supId = selSup[active] || filtSup[0]?.id || "";
  const sup = suppliers.find(s => s.id === supId);
  const existingOrder = orders.find(ord => ord.type === active);
  
  const createOrder = (sentVia: string) => {
    if (existingOrder) {
      onUpdateProject({ orders: orders.map(ord => ord.type === active ? { ...ord, status: "sent", sentVia, date: new Date().toISOString().split('T')[0] } : ord) });
    } else {
      const newOrder = { id: Math.random().toString(36).substr(2, 9), code: nextOrderCode(active), type: active, supplierId: supId, date: new Date().toISOString().split('T')[0], status: "sent", sentVia, rows: o.rows };
      onUpdateProject({ orders: [...orders, newOrder] });
    }
  };
  
  const updateStatus = (newStatus: string) => {
    if (existingOrder) {
      onUpdateProject({ orders: orders.map(ord => ord.type === active ? { ...ord, status: newStatus } : ord) });
    }
  };
  
  return (
    <div className="space-y-6">
      <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
        {Object.entries(ORDERS).map(([k, v]: [string, any]) => (
          <button 
            key={k} 
            onClick={() => setActive(k)} 
            className={cn(
              "flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap",
              active === k ? "bg-[#c17f4e] text-white shadow-lg shadow-[#c17f4e33]" : "bg-[#2d3239] text-[#9a9590] border border-[#3e454f]"
            )}
          >
            <v.icon size={14} />
            {v.label}
          </button>
        ))}
      </div>

      <Card 
        title={`${o.label} - ${existingOrder?.code || nextOrderCode(active)}`}
        actions={
          <div className="flex gap-2">
            {filtSup.length > 0 && (
              <select 
                className="bg-[#22262d] border border-[#3e454f] rounded-lg px-3 py-1 text-xs text-[#e8e4de] outline-none"
                value={supId}
                onChange={e => setSelSup(s => ({ ...s, [active]: e.target.value }))}
              >
                {filtSup.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            )}
            {existingOrder && (
              <select 
                className="bg-[#22262d] border border-[#3e454f] rounded-lg px-3 py-1 text-xs text-[#e8e4de] outline-none"
                value={existingOrder.status}
                onChange={e => updateStatus(e.target.value)}
              >
                {Object.entries(ORDER_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            )}
            <Button variant="secondary" size="sm" onClick={() => createOrder("print")}><Printer size={14} /></Button>
            <Button variant="primary" size="sm" onClick={() => createOrder("email")} disabled={!sup?.email}><Mail size={14} /></Button>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[11px]">
            <thead>
              <tr className="text-[10px] uppercase tracking-widest text-[#666b72] border-b border-[#3e454f]">
                {o.cols.map((h: string) => <th key={h} className="pb-4">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3e454f]">
              {o.rows.map((r: any, i: number) => (
                <tr key={i} className="hover:bg-[#2d3239] transition-colors">
                  {o.row(r).map((c: any, j: number) => (
                    <td key={j} className={cn("py-3", j === 1 ? "font-bold text-[#c17f4e]" : "")}>{c}</td>
                  ))}
                </tr>
              ))}
              {o.rows.length === 0 && (
                <tr>
                  <td colSpan={o.cols.length} className="py-8 text-center text-[#666b72] italic">Δεν υπάρχουν δεδομένα</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

const TabKyria = ({ project, onUpdateProject, clients }: { project: Project, onUpdateProject: (u: Partial<Project>) => void, clients: Client[] }) => (
  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
    <Card title="Βασικά Στοιχεία Έργου">
      <div className="space-y-4">
        <Input label="Τίτλος Έργου" value={project.title} onChange={(e) => onUpdateProject({ title: e.target.value })} />
        <div className="grid grid-cols-2 gap-4">
          <Input label="Κωδικός" value={project.code} onChange={(e) => onUpdateProject({ code: e.target.value })} />
          <Select label="Κατάσταση" value={project.status} onChange={(e: any) => onUpdateProject({ status: e.target.value })}>
            {Object.entries(STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </div>
        <Select label="Πελάτης" value={project.clientId} onChange={(e: any) => onUpdateProject({ clientId: e.target.value })}>
          {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Input label="Διεύθυνση Έργου" value={project.address} onChange={(e) => onUpdateProject({ address: e.target.value })} />
        <Input label="Ημερομηνία" type="date" value={project.date} onChange={(e) => onUpdateProject({ date: e.target.value })} />
      </div>
    </Card>
    <Card title="Σημειώσεις & Παρατηρήσεις">
      <textarea 
        className="w-full h-64 bg-[#2d3239] border border-[#3e454f] rounded-xl p-4 text-sm text-[#e8e4de] focus:ring-2 focus:ring-[#c17f4e] focus:border-transparent outline-none transition-all resize-none"
        placeholder="Προσθέστε σημειώσεις για το έργο..."
        value={project.notes}
        onChange={(e) => onUpdateProject({ notes: e.target.value })}
      ></textarea>
    </Card>
  </div>
);

const TabPayments = ({ project, onUpdateProject }: { project: Project, onUpdateProject: (u: Partial<Project>) => void }) => {
  const handleAddPayment = () => {
    const newPayment: Payment = {
      id: Math.random().toString(36).substr(2, 9),
      date: new Date().toISOString().split('T')[0],
      amount: 0,
      method: 'Μετρητά',
      notes: ''
    };
    onUpdateProject({ payments: [...(project.payments || []), newPayment] });
  };

  const handleUpdatePayment = (id: string, updates: Partial<Payment>) => {
    onUpdateProject({
      payments: project.payments?.map(p => p.id === id ? { ...p, ...updates } : p)
    });
  };

  const handleRemovePayment = (id: string) => {
    onUpdateProject({
      payments: project.payments?.filter(p => p.id !== id)
    });
  };

  const totalPaid = project.payments?.reduce((sum, p) => sum + p.amount, 0) || 0;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <MiniCard label="Συνολικό Ποσό" value={eur(0)} /> {/* Need pricing subtotal here ideally */}
        <MiniCard label="Εισπράξεις" value={eur(totalPaid)} colorClass="text-[#4caf82]" />
        <MiniCard label="Υπόλοιπο" value={eur(0 - totalPaid)} colorClass="text-[#c06060]" />
      </div>

      <Card title="Ιστορικό Πληρωμών" actions={<Button onClick={handleAddPayment} size="sm"><Plus size={14} /> Προσθήκη</Button>}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-[10px] uppercase tracking-widest text-[#666b72] border-b border-[#3e454f]">
                <th className="pb-4">Ημερομηνία</th>
                <th className="pb-4">Ποσό</th>
                <th className="pb-4">Τρόπος</th>
                <th className="pb-4">Σημειώσεις</th>
                <th className="pb-4 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3e454f]">
              {project.payments?.map((p) => (
                <tr key={p.id} className="group hover:bg-[#2d3239] transition-colors">
                  <td className="py-2"><input type="date" value={p.date} onChange={(e) => handleUpdatePayment(p.id, { date: e.target.value })} className="bg-transparent border-none focus:ring-0 p-0 text-xs" /></td>
                  <td className="py-2"><input type="number" value={p.amount} onChange={(e) => handleUpdatePayment(p.id, { amount: parseFloat(e.target.value) })} className="bg-transparent border-none focus:ring-0 p-0 text-xs font-bold" /></td>
                  <td className="py-2">
                    <select value={p.method} onChange={(e) => handleUpdatePayment(p.id, { method: e.target.value })} className="bg-transparent border-none focus:ring-0 p-0 text-xs">
                      <option>Μετρητά</option>
                      <option>Τράπεζα</option>
                      <option>Επιταγή</option>
                    </select>
                  </td>
                  <td className="py-2"><input type="text" value={p.notes} onChange={(e) => handleUpdatePayment(p.id, { notes: e.target.value })} className="bg-transparent border-none focus:ring-0 p-0 text-xs w-full" placeholder="..." /></td>
                  <td className="py-2 text-right">
                    <button onClick={() => handleRemovePayment(p.id)} className="p-1 text-[#666b72] hover:text-[#c06060] opacity-0 group-hover:opacity-100 transition-opacity">
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
              {(!project.payments || project.payments.length === 0) && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#666b72] italic">Δεν υπάρχουν πληρωμές</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

const TabInvoices = ({ project, onUpdateProject }: { project: Project, onUpdateProject: (u: Partial<Project>) => void }) => {
  const handleAddInvoice = () => {
    const newInvoice: Invoice = {
      id: Math.random().toString(36).substr(2, 9),
      number: '',
      date: new Date().toISOString().split('T')[0],
      amount: 0,
      type: 'ΤΔΑ'
    };
    onUpdateProject({ invoices: [...(project.invoices || []), newInvoice] });
  };

  const handleUpdateInvoice = (id: string, updates: Partial<Invoice>) => {
    onUpdateProject({
      invoices: project.invoices?.map(i => i.id === id ? { ...i, ...updates } : i)
    });
  };

  const handleRemoveInvoice = (id: string) => {
    onUpdateProject({
      invoices: project.invoices?.filter(i => i.id !== id)
    });
  };

  return (
    <Card title="Παραστατικά / Τιμολόγια" actions={<Button onClick={handleAddInvoice} size="sm"><Plus size={14} /> Προσθήκη</Button>}>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="text-[10px] uppercase tracking-widest text-[#666b72] border-b border-[#3e454f]">
              <th className="pb-4">Αρ. Παραστατικού</th>
              <th className="pb-4">Τύπος</th>
              <th className="pb-4">Ημερομηνία</th>
              <th className="pb-4">Ποσό</th>
              <th className="pb-4 text-right"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#3e454f]">
            {project.invoices?.map((inv) => (
              <tr key={inv.id} className="group hover:bg-[#2d3239] transition-colors">
                <td className="py-2"><input type="text" value={inv.number} onChange={(e) => handleUpdateInvoice(inv.id, { number: e.target.value })} className="bg-transparent border-none focus:ring-0 p-0 text-xs font-bold" placeholder="0001" /></td>
                <td className="py-2">
                  <select value={inv.type} onChange={(e) => handleUpdateInvoice(inv.id, { type: e.target.value })} className="bg-transparent border-none focus:ring-0 p-0 text-xs">
                    <option>ΤΔΑ</option>
                    <option>ΤΠΥ</option>
                    <option>ΑΠΥ</option>
                    <option>Πιστωτικό</option>
                  </select>
                </td>
                <td className="py-2"><input type="date" value={inv.date} onChange={(e) => handleUpdateInvoice(inv.id, { date: e.target.value })} className="bg-transparent border-none focus:ring-0 p-0 text-xs" /></td>
                <td className="py-2"><input type="number" value={inv.amount} onChange={(e) => handleUpdateInvoice(inv.id, { amount: parseFloat(e.target.value) })} className="bg-transparent border-none focus:ring-0 p-0 text-xs font-bold" /></td>
                <td className="py-2 text-right">
                  <button onClick={() => handleRemoveInvoice(inv.id)} className="p-1 text-[#666b72] hover:text-[#c06060] opacity-0 group-hover:opacity-100 transition-opacity">
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
            {(!project.invoices || project.invoices.length === 0) && (
              <tr>
                <td colSpan={5} className="py-8 text-center text-[#666b72] italic">Δεν υπάρχουν παραστατικά</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
};

const TabExtras = ({ project, onUpdateProject }: { project: Project, onUpdateProject: (u: Partial<Project>) => void }) => {
  const handleAddExtra = () => {
    const newExtra: ExtraWork = {
      id: Math.random().toString(36).substr(2, 9),
      description: '',
      amount: 0,
      qty: 1,
      date: new Date().toISOString().split('T')[0]
    };
    onUpdateProject({ extras: [...(project.extras || []), newExtra] });
  };

  const handleUpdateExtra = (id: string, updates: any) => {
    onUpdateProject({
      extras: project.extras?.map(e => e.id === id ? { ...e, ...updates } : e)
    });
  };

  const handleRemoveExtra = (id: string) => {
    onUpdateProject({
      extras: project.extras?.filter(e => e.id !== id)
    });
  };

  return (
    <Card title="Επιπλέον Εργασίες / Υλικά" actions={<Button onClick={handleAddExtra} size="sm"><Plus size={14} /> Προσθήκη</Button>}>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="text-[10px] uppercase tracking-widest text-[#666b72] border-b border-[#3e454f]">
              <th className="pb-4">Περιγραφή</th>
              <th className="pb-4">Ποσότητα</th>
              <th className="pb-4">Τιμή Μονάδας</th>
              <th className="pb-4">Σύνολο</th>
              <th className="pb-4 text-right"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#3e454f]">
            {project.extras?.map((e) => (
              <tr key={e.id} className="group hover:bg-[#2d3239] transition-colors">
                <td className="py-2"><input type="text" value={e.description} onChange={(ev) => handleUpdateExtra(e.id, { description: ev.target.value })} className="bg-transparent border-none focus:ring-0 p-0 text-xs font-bold w-full" placeholder="Περιγραφή..." /></td>
                <td className="py-2"><input type="number" value={e.qty} onChange={(ev) => handleUpdateExtra(e.id, { qty: parseFloat(ev.target.value) })} className="bg-transparent border-none focus:ring-0 p-0 text-xs w-20" /></td>
                <td className="py-2"><input type="number" value={e.amount} onChange={(ev) => handleUpdateExtra(e.id, { amount: parseFloat(ev.target.value) })} className="bg-transparent border-none focus:ring-0 p-0 text-xs font-bold w-24" /></td>
                <td className="py-2 text-[#c17f4e] font-bold">{eur(e.qty * e.amount)}</td>
                <td className="py-2 text-right">
                  <button onClick={() => handleRemoveExtra(e.id)} className="p-1 text-[#666b72] hover:text-[#c06060] opacity-0 group-hover:opacity-100 transition-opacity">
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
            {(!project.extras || project.extras.length === 0) && (
              <tr>
                <td colSpan={5} className="py-8 text-center text-[#666b72] italic">Δεν υπάρχουν επιπλέον εργασίες</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
};

const TabAgreement = ({ project, client, settings, pricing }: any) => {
  return (
    <Card title="Συμφωνητικό / Παραγγελία">
      <div className="bg-white text-black p-12 rounded-xl shadow-2xl max-w-4xl mx-auto font-serif leading-relaxed">
        <div className="flex justify-between items-start border-b-2 border-black pb-8 mb-8">
          <div>
            <div className="text-3xl font-black uppercase tracking-tighter mb-2">{settings?.company_name || 'FlowOS'}</div>
            <div className="text-sm">{settings?.company_address}</div>
            <div className="text-sm">Τηλ: {settings?.company_phone}</div>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold uppercase mb-1">Ιδιωτικό Συμφωνητικό</div>
            <div className="text-sm">Αρ. Έργου: {project.code}</div>
            <div className="text-sm">Ημερομηνία: {new Date().toLocaleDateString('el-GR')}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-12 mb-10">
          <div>
            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Ο Εργολήπτης</div>
            <div className="font-bold">{settings?.company_name}</div>
            <div className="text-sm">ΑΦΜ: {settings?.company_afm || '—'}</div>
          </div>
          <div className="text-right">
            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Ο Εργοδότης</div>
            <div className="font-bold">{client?.name}</div>
            <div className="text-sm">Διεύθυνση: {client?.address}</div>
            <div className="text-sm">Τηλ: {client?.phone}</div>
          </div>
        </div>

        <div className="mb-10">
          <h4 className="font-bold border-b border-black mb-4 pb-1 uppercase text-xs tracking-widest">Αντικείμενο Εργασιών</h4>
          <p className="text-sm mb-4">
            Ο εργολήπτης αναλαμβάνει την κατασκευή και τοποθέτηση κουφωμάτων αλουμινίου στο έργο "{project.title}" 
            που βρίσκεται στην διεύθυνση {project.address || client?.address}, σύμφωνα με τις τεχνικές προδιαγραφές που ακολουθούν:
          </p>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-black text-left">
                <th className="py-2">Περιγραφή</th>
                <th className="py-2">Διαστάσεις</th>
                <th className="py-2 text-right">Τεμ.</th>
              </tr>
            </thead>
            <tbody>
              {project.windows?.map((w: any, i: number) => (
                <tr key={i} className="border-b border-gray-100">
                  <td className="py-2">{w.type} {w.typology} ({w.series})</td>
                  <td className="py-2 font-mono">{w.width}x{w.height}</td>
                  <td className="py-2 text-right">{w.quantity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mb-10">
          <h4 className="font-bold border-b border-black mb-4 pb-1 uppercase text-xs tracking-widest">Οικονομικοί Όροι</h4>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span>Συνολική Αξία (προ ΦΠΑ):</span>
              <span className="font-bold">{eur(pricing?.subtotal || 0)}</span>
            </div>
            <div className="flex justify-between">
              <span>ΦΠΑ 24%:</span>
              <span className="font-bold">{eur(pricing?.vat || 0)}</span>
            </div>
            <div className="flex justify-between text-lg font-black border-t border-black pt-2">
              <span>ΤΕΛΙΚΟ ΠΟΣΟ:</span>
              <span>{eur(pricing?.total || 0)}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-24 mt-24 text-center">
          <div>
            <div className="border-t border-black pt-2 text-xs uppercase font-bold">Ο Εργολήπτης</div>
          </div>
          <div>
            <div className="border-t border-black pt-2 text-xs uppercase font-bold">Ο Εργοδότης</div>
          </div>
        </div>
      </div>
      <div className="flex justify-center mt-8">
        <Button onClick={() => window.print()} className="shadow-xl shadow-[#c17f4e33]"><Printer size={18} /> Εκτύπωση Συμφωνητικού</Button>
      </div>
    </Card>
  );
};

const AllOrders = ({ projects, standaloneOrders, suppliers, clients, setPage, setSelectedProjectId }: any) => {
  const [filter, setFilter] = useState("all");
  const allOrders = [
    ...projects.flatMap((p: any) => (p.orders || []).map((o: any) => ({ ...o, projectId: p.id, projectCode: p.code, projectTitle: p.title, clientId: p.clientId }))),
    ...standaloneOrders.map((o: any) => ({ ...o, standalone: true }))
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  
  const filtered = filter === "all" ? allOrders : allOrders.filter(o => o.status === filter);
  const getSupplier = (sid: string) => suppliers.find((s: any) => s.id === sid);
  const getClient = (cid: string) => clients.find((c: any) => c.id === cid);
  
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-black tracking-tight text-[#e8e4de]">📦 Όλες οι Παραγγελίες</h2>
      </div>
      
      <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
        {[["all", "Όλες"], ["pending", "Εκκρεμείς"], ["sent", "Σταλμένες"], ["received", "Παραδομένες"]].map(([k, l]) => (
          <button 
            key={k} 
            onClick={() => setFilter(k)} 
            className={cn(
              "px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap",
              filter === k ? "bg-[#c17f4e] text-white" : "bg-[#2d3239] text-[#9a9590] border border-[#3e454f]"
            )}
          >
            {l} ({k === "all" ? allOrders.length : allOrders.filter(o => o.status === k).length})
          </button>
        ))}
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-[10px] uppercase tracking-widest text-[#666b72] border-b border-[#3e454f]">
                <th className="pb-4">Κωδικός</th>
                <th className="pb-4">Τύπος</th>
                <th className="pb-4">Έργο</th>
                <th className="pb-4">Προμηθευτής</th>
                <th className="pb-4">Ημ/νία</th>
                <th className="pb-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3e454f]">
              {filtered.map((o: any) => {
                const sup = getSupplier(o.supplierId);
                const cl = getClient(o.clientId);
                return (
                  <tr 
                    key={o.id} 
                    className="group hover:bg-[#2d3239] transition-colors cursor-pointer"
                    onClick={() => {
                      if (!o.standalone) {
                        setSelectedProjectId(o.projectId);
                        setPage('pricing');
                      }
                    }}
                  >
                    <td className="py-4 font-bold text-[#c17f4e]">{o.code}</td>
                    <td className="py-4">
                      <span className="bg-[#5b8fc922] text-[#5b8fc9] px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider">{o.type}</span>
                    </td>
                    <td className="py-4">
                      {o.standalone ? (
                        <span className="text-[#666b72] italic">Standalone</span>
                      ) : (
                        <div>
                          <div className="font-bold">{o.projectTitle}</div>
                          <div className="text-[10px] text-[#9a9590]">{cl?.name}</div>
                        </div>
                      )}
                    </td>
                    <td className="py-4 text-[#9a9590]">{sup?.name || "—"}</td>
                    <td className="py-4 text-[#666b72]">{o.date}</td>
                    <td className="py-4">
                      <span className={cn(
                        "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider",
                        ORDER_STATUS_COLOR[o.status] === "#c9a84c" ? "bg-[#c9a84c22] text-[#c9a84c]" :
                        ORDER_STATUS_COLOR[o.status] === "#5b8fc9" ? "bg-[#5b8fc922] text-[#5b8fc9]" :
                        ORDER_STATUS_COLOR[o.status] === "#4caf82" ? "bg-[#4caf8222] text-[#4caf82]" : "bg-[#666b7222] text-[#666b72]"
                      )}>
                        {ORDER_STATUS[o.status]}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#666b72] italic">Δεν βρέθηκαν παραγγελίες</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

const ClientsPage = ({ clients, onAddClient, onRemoveClient }: any) => {
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", email: "", address: "", city: "", category: "Ιδιώτης", source: "Σύσταση" });
  const CATEGORIES = ["Ιδιώτης", "Τεχνική Εταιρεία", "Αρχιτέκτονας", "Κατασκευαστής"];
  const SOURCES = ["Σύσταση", "Google", "Facebook", "Instagram", "Άλλο"];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-black tracking-tight text-[#e8e4de]">👥 Πελάτες</h2>
        <Button onClick={() => setShowNew(true)}><Plus size={18} /> Νέος Πελάτης</Button>
      </div>

      {showNew && (
        <Card title="Προσθήκη Πελάτη" className="border-[#c17f4e44]">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
            <Input label="Ονοματεπώνυμο" value={form.name} onChange={(e: any) => setForm({ ...form, name: e.target.value })} />
            <Input label="Τηλέφωνο" value={form.phone} onChange={(e: any) => setForm({ ...form, phone: e.target.value })} />
            <Input label="Email" value={form.email} onChange={(e: any) => setForm({ ...form, email: e.target.value })} />
            <Input label="Διεύθυνση" value={form.address} onChange={(e: any) => setForm({ ...form, address: e.target.value })} />
            <Input label="Πόλη" value={form.city} onChange={(e: any) => setForm({ ...form, city: e.target.value })} />
            <Select label="Κατηγορία" value={form.category} onChange={(e: any) => setForm({ ...form, category: e.target.value })}>
              {CATEGORIES.map(c => <option key={c}>{c}</option>)}
            </Select>
            <Select label="Πηγή" value={form.source} onChange={(e: any) => setForm({ ...form, source: e.target.value })}>
              {SOURCES.map(s => <option key={s}>{s}</option>)}
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowNew(false)}>Ακύρωση</Button>
            <Button onClick={() => { onAddClient(form); setShowNew(false); setForm({ name: "", phone: "", email: "", address: "", city: "", category: "Ιδιώτης", source: "Σύσταση" }); }}>
              <Save size={16} /> Αποθήκευση
            </Button>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {clients.map((c: any) => (
          <div key={c.id} className="group bg-[#333a42] rounded-3xl border border-[#3e454f] p-6 hover:border-[#c17f4e] transition-all">
            <div className="flex justify-between items-start mb-4">
              <div className="w-12 h-12 rounded-2xl bg-[#2d3239] flex items-center justify-center text-[#e8e4de] font-black text-xl">
                {c.name.charAt(0)}
              </div>
              <button onClick={() => onRemoveClient(c.id)} className="p-2 text-[#666b72] hover:text-[#c06060] opacity-0 group-hover:opacity-100 transition-all">
                <Trash2 size={16} />
              </button>
            </div>
            <h3 className="text-lg font-bold text-[#e8e4de] mb-1">{c.name}</h3>
            <div className="text-[10px] font-bold text-[#c17f4e] uppercase tracking-widest mb-4">{c.category}</div>
            <div className="space-y-2 text-xs text-[#9a9590]">
              <div className="flex items-center gap-2"><Phone size={12} /> {c.phone}</div>
              <div className="flex items-center gap-2"><Mail size={12} /> {c.email}</div>
              <div className="flex items-center gap-2"><MapPin size={12} /> {c.city}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const SuppliersPage = ({ suppliers, onAddSupplier, onRemoveSupplier, onUpdateSupplier }: any) => {
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ name: "", contact: "", phone: "", email: "", viber: "", type: "Προφίλ" });
  const TYPES = ["Προφίλ", "Τζάμια", "Ρολά", "Εξαρτήματα", "Γενικός"];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-black tracking-tight text-[#e8e4de]">🚚 Προμηθευτές</h2>
        <Button onClick={() => setShowNew(true)}><Plus size={18} /> Νέος Προμηθευτής</Button>
      </div>

      {showNew && (
        <Card title="Προσθήκη Προμηθευτή" className="border-[#c17f4e44]">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
            <Input label="Επωνυμία" value={form.name} onChange={(e: any) => setForm({ ...form, name: e.target.value })} />
            <Input label="Υπεύθυνος" value={form.contact} onChange={(e: any) => setForm({ ...form, contact: e.target.value })} />
            <Input label="Τηλέφωνο" value={form.phone} onChange={(e: any) => setForm({ ...form, phone: e.target.value })} />
            <Input label="Email" value={form.email} onChange={(e: any) => setForm({ ...form, email: e.target.value })} />
            <Input label="Viber" value={form.viber} onChange={(e: any) => setForm({ ...form, viber: e.target.value })} />
            <Select label="Κατηγορία" value={form.type} onChange={(e: any) => setForm({ ...form, type: e.target.value })}>
              {TYPES.map(t => <option key={t}>{t}</option>)}
            </Select>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => { onAddSupplier(form); setShowNew(false); setForm({ name: "", contact: "", phone: "", email: "", viber: "", type: "Προφίλ" }); }}>Αποθήκευση</Button>
            <Button variant="secondary" onClick={() => setShowNew(false)}>Ακύρωση</Button>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {suppliers.map((s: any) => (
          <div key={s.id}>
            <Card className="group relative overflow-hidden">
              <div className="absolute top-0 right-0 p-2 opacity-0 group-hover:opacity-100 transition-opacity">
                <button onClick={() => onRemoveSupplier(s.id)} className="p-2 text-[#666b72] hover:text-[#c06060] transition-colors">
                  <Trash2 size={16} />
                </button>
              </div>
              <div className="flex items-center gap-4 mb-4">
                <div className="w-12 h-12 rounded-2xl bg-[#c17f4e22] flex items-center justify-center text-[#c17f4e]">
                  <Truck size={24} />
                </div>
                <div>
                  <div className="font-black text-lg text-[#e8e4de] tracking-tight">{s.name}</div>
                  <div className="text-[10px] bg-[#3e454f] text-[#9a9590] px-2 py-0.5 rounded-full inline-block uppercase tracking-wider font-bold">{s.type}</div>
                </div>
              </div>
              <div className="space-y-3">
                <div className="flex items-center gap-3 text-sm text-[#9a9590]">
                  <UserIcon size={14} className="text-[#666b72]" />
                  {s.contact || "—"}
                </div>
                <div className="flex items-center gap-3 text-sm text-[#9a9590]">
                  <Phone size={14} className="text-[#666b72]" />
                  {s.phone || "—"}
                </div>
                <div className="flex items-center gap-3 text-sm text-[#9a9590]">
                  <Mail size={14} className="text-[#666b72]" />
                  <span className="truncate">{s.email || "—"}</span>
                </div>
              </div>
              <div className="mt-6 pt-6 border-t border-[#3e454f] flex gap-2">
                <Button variant="secondary" className="flex-1" size="sm">Επεξεργασία</Button>
                <Button variant="ghost" size="sm">Παραγγελίες</Button>
              </div>
            </Card>
          </div>
        ))}
      </div>
    </div>
  );
};

const DBAdmin = ({ catalog, setCatalog }: any) => {
  const [scanLoading, setScanLoading] = useState(false);
  const [scanResult, setScanResult] = useState<any>(null);
  
  const handleCatalogScan = async (e: any) => {
    const f = e.target.files[0];
    if (!f) return;
    setScanLoading(true);
    setScanResult(null);
    
    const reader = new FileReader();
    reader.onload = async (ev: any) => {
      try {
        const b64 = ev.target.result.split(",")[1];
        const response = await genAI.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: [
            {
              inlineData: {
                data: b64,
                mimeType: f.type
              }
            },
            {
              text: "Αυτή είναι μια εικόνα από έναν κατάλογο αλουμινίου. Εξήγαγε τις σειρές και τις τιμές σε μορφή JSON: {\"series\":[{\"name\":\"\",\"pricePerKg\":0}]}"
            }
          ],
          config: {
            responseMimeType: "application/json"
          }
        });
        const data = JSON.parse(response.text || "{}");
        setScanResult(data);
      } catch (err) {
        console.error(err);
        setScanResult({ error: "Σφάλμα κατά την ανάλυση" });
      }
      setScanLoading(false);
    };
    reader.readAsDataURL(f);
  };
  
  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-black tracking-tight text-[#e8e4de]">🗄 Database / Admin</h2>
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="AI Catalog Scanner" className="border-dashed border-2 border-[#c17f4e44] bg-[#c17f4e05]">
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="w-16 h-16 rounded-3xl bg-[#c17f4e22] flex items-center justify-center text-[#c17f4e] mb-6">
              <RefreshCw size={32} className={cn(scanLoading && "animate-spin")} />
            </div>
            <h4 className="text-lg font-bold mb-2">Αυτόματη Εισαγωγή Καταλόγου</h4>
            <p className="text-sm text-[#9a9590] max-w-xs mb-8">Ανεβάστε μια φωτογραφία από τον τιμοκατάλογο του προμηθευτή σας και το AI θα εξάγει αυτόματα τις τιμές.</p>
            
            <label className={cn(
              "cursor-pointer px-8 py-4 rounded-2xl font-black text-sm transition-all flex items-center gap-3",
              scanLoading ? "bg-[#3e454f] text-[#666b72]" : "bg-[#c17f4e] text-white hover:scale-105 shadow-xl shadow-[#c17f4e33]"
            )}>
              {scanLoading ? "Ανάλυση..." : "Επιλογή Αρχείου"}
              <input type="file" accept="image/*" className="hidden" onChange={handleCatalogScan} disabled={scanLoading} />
            </label>
          </div>

          {scanResult && (
            <div className="mt-6 p-4 bg-[#22262d] rounded-xl border border-[#3e454f]">
              {scanResult.error ? (
                <div className="text-[#c06060] text-sm font-bold flex items-center gap-2">
                  <X size={16} /> {scanResult.error}
                </div>
              ) : (
                <div>
                  <div className="text-[#4caf82] text-sm font-bold flex items-center gap-2 mb-4">
                    <Check size={16} /> Βρέθηκαν {scanResult.series?.length || 0} σειρές
                  </div>
                  <div className="space-y-2">
                    {scanResult.series?.map((s: any, i: number) => (
                      <div key={i} className="flex justify-between items-center p-2 bg-[#2d3239] rounded-lg text-xs">
                        <span className="font-bold">{s.name}</span>
                        <span className="text-[#c17f4e]">{eur(s.pricePerKg)}/kg</span>
                      </div>
                    ))}
                  </div>
                  <Button className="w-full mt-4" size="sm">Εισαγωγή στη Βάση</Button>
                </div>
              )}
            </div>
          )}
        </Card>

        <Card title="Στατιστικά Βάσης">
          <div className="space-y-4">
            <div className="flex justify-between items-center p-4 bg-[#2d3239] rounded-xl border border-[#3e454f]">
              <div>
                <div className="font-bold text-sm">Είδη Καταλόγου</div>
                <div className="text-xs text-[#9a9590]">{(catalog?.length || 0)} καταχωρήσεις</div>
              </div>
              <Button variant="ghost" size="sm">Διαχείριση</Button>
            </div>
            <div className="flex justify-between items-center p-4 bg-[#2d3239] rounded-xl border border-[#3e454f]">
              <div>
                <div className="font-bold text-sm">Προμηθευτές</div>
                <div className="text-xs text-[#9a9590]">3 ενεργοί</div>
              </div>
              <Button variant="ghost" size="sm">Διαχείριση</Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};

const TabAIAssistant = ({ project, client }: { project: Project, client: Client | undefined }) => {
  const [messages, setMessages] = useState<{ role: 'user' | 'ai', text: string }[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const chatRef = useRef<HTMLDivElement>(null);
  
  const sendMessage = async () => {
    if (!input.trim() || loading) return;
    const userMsg = input.trim();
    setInput("");
    setMessages(prev => [...prev, { role: "user", text: userMsg }]);
    setLoading(true);
    
    const context = `Έργο: ${project.title}, Πελάτης: ${client?.name || "—"}, Κουφώματα: ${(project.windows || []).length}\n\nΕρώτηση: ${userMsg}`;
    
    try {
      const response = await genAI.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: context,
        config: {
          systemInstruction: "Είσαι ένας βοηθός AI για μια εταιρεία κουφωμάτων αλουμινίου. Απάντησε σύντομα και επαγγελματικά στα ελληνικά.",
        }
      });
      const aiText = response.text || "Σφάλμα";
      setMessages(prev => [...prev, { role: "ai", text: aiText }]);
    } catch (err) {
      console.error(err);
      setMessages(prev => [...prev, { role: "ai", text: "⚠️ Σφάλμα επικοινωνίας με το AI" }]);
    }
    setLoading(false);
    setTimeout(() => chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: "smooth" }), 100);
  };
  
  return (
    <Card title="🤖 AI Assistant">
      <div className="h-[450px] flex flex-col">
        <div ref={chatRef} className="flex-1 overflow-y-auto py-4 space-y-4 mb-4 scrollbar-hide">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-[#666b72] opacity-50">
              <BarChart3 size={48} className="mb-4" />
              <p className="text-sm italic">Κάντε μια ερώτηση για το έργο...</p>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={cn("flex gap-3", m.role === 'user' ? "flex-row-reverse" : "")}>
              <div className={cn(
                "w-8 h-8 rounded-full flex items-center justify-center shrink-0",
                m.role === 'user' ? "bg-[#c17f4e]" : "bg-[#5b8fc9]"
              )}>
                {m.role === 'user' ? <UserIcon size={14} /> : <BarChart3 size={14} />}
              </div>
              <div className={cn(
                "max-w-[80%] p-3 rounded-2xl text-sm",
                m.role === 'user' ? "bg-[#c17f4e22] text-[#e8e4de] rounded-tr-none" : "bg-[#2d3239] text-[#e8e4de] rounded-tl-none border border-[#3e454f]"
              )}>
                {m.text}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex gap-3">
              <div className="w-8 h-8 rounded-full bg-[#5b8fc9] flex items-center justify-center animate-pulse">
                <BarChart3 size={14} />
              </div>
              <div className="bg-[#2d3239] p-3 rounded-2xl rounded-tl-none border border-[#3e454f]">
                <div className="flex gap-1">
                  <div className="w-1 h-1 bg-[#666b72] rounded-full animate-bounce"></div>
                  <div className="w-1 h-1 bg-[#666b72] rounded-full animate-bounce delay-75"></div>
                  <div className="w-1 h-1 bg-[#666b72] rounded-full animate-bounce delay-150"></div>
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="flex gap-2">
          <input 
            className="flex-1 bg-[#22262d] border border-[#3e454f] rounded-xl px-4 py-2 text-sm text-[#e8e4de] outline-none focus:border-[#c17f4e]" 
            value={input} 
            onChange={e => setInput(e.target.value)} 
            onKeyPress={e => e.key === "Enter" && sendMessage()} 
            placeholder="Ρωτήστε το AI..."
          />
          <Button onClick={sendMessage} disabled={loading} size="sm">
            <ChevronRight size={18} />
          </Button>
        </div>
      </div>
    </Card>
  );
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [page, setPage] = useState('dashboard');
  const [standaloneOrders, setStandaloneOrders] = useState<any[]>([]);
  
  const [clients, setClients] = useState<Client[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [workspaceTab, setWorkspaceTab] = useState('prometrisi');
  const [loading, setLoading] = useState(true);

  const TABS = [
    { id: 'prometrisi', label: 'Προμέτρηση', icon: List },
    { id: 'analysis', label: 'Ανάλυση', icon: BarChart3 },
    { id: 'offer', label: 'Προσφορά', icon: FileText },
    { id: 'agreement', label: 'Συμφωνητικό', icon: Check },
    { id: 'orders', label: 'Παραγγελίες', icon: ShoppingCart },
    { id: 'kyria', label: 'Στοιχεία', icon: Home },
    { id: 'payments', label: 'Πληρωμές', icon: CreditCard },
    { id: 'invoices', label: 'Παραστατικά', icon: Receipt },
    { id: 'extras', label: 'Extras', icon: PlusCircle },
    { id: 'ai', label: 'AI Assistant', icon: BarChart3 },
  ];

  // Auth
  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (!u) setLoading(false);
    });
  }, []);

  const [authError, setAuthError] = useState<string | null>(null);

  const handleSignIn = async () => {
    try {
      setAuthError(null);
      await signInWithGoogle();
    } catch (error: any) {
      if (error.code === 'auth/popup-blocked') {
        setAuthError('Το αναδυόμενο παράθυρο αποκλείστηκε. Παρακαλώ επιτρέψτε τα αναδυόμενα παράθυρα για αυτόν τον ιστότοπο και δοκιμάστε ξανά.');
      } else {
        setAuthError('Σφάλμα σύνδεσης. Παρακαλώ δοκιμάστε ξανά.');
      }
      console.error(error);
    }
  };

  // Data Fetching
  useEffect(() => {
    if (!user) return;

    // Bootstrap initial data if empty
    const bootstrap = async () => {
      try {
        const catSnap = await getDocs(collection(db, 'catalog'));
        if (catSnap.empty) {
          const demoCatalog = [
            { type: 'Sliding', typology: 'S1', series: 'Alumil S560', pricePerSqm: 120, laborPerSqm: 40, createdBy: user.uid },
            { type: 'Opening', typology: 'O1', series: 'Alumil M11000', pricePerSqm: 150, laborPerSqm: 60, createdBy: user.uid },
            { type: 'Fixed', typology: 'F1', series: 'Alumil M9660', pricePerSqm: 90, laborPerSqm: 30, createdBy: user.uid }
          ];
          for (const item of demoCatalog) {
            await addDoc(collection(db, 'catalog'), item);
          }
        }

        const clientSnap = await getDocs(query(collection(db, 'clients'), where('createdBy', '==', user.uid)));
        if (clientSnap.empty) {
          await addDoc(collection(db, 'clients'), {
            name: 'Δημήτρης Παπαδόπουλος',
            email: 'dimitris@example.com',
            phone: '2101234567',
            address: 'Λεωφ. Κηφισίας 123, Αθήνα',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            createdBy: user.uid
          });
        }

        const settingsSnap = await getDoc(doc(db, 'settings', user.uid));
        if (!settingsSnap.exists()) {
          await setDoc(doc(db, 'settings', user.uid), {
            company_name: 'ALUSTRACTOR O.E.',
            company_phone: '2100000000',
            company_email: 'info@alustractor.gr',
            company_address: 'Αθήνα, Ελλάδα',
            updatedAt: new Date().toISOString()
          });
        }
      } catch (err) {
        console.error('Bootstrap error:', err);
      }
    };

    bootstrap();

    const unsubClients = onSnapshot(
      query(collection(db, 'clients'), where('createdBy', '==', user.uid), orderBy('createdAt', 'desc')),
      (snap) => setClients(snap.docs.map(d => ({ id: d.id, ...d.data() } as Client))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'clients')
    );

    const unsubProjects = onSnapshot(
      query(collection(db, 'projects'), where('createdBy', '==', user.uid), orderBy('createdAt', 'desc')),
      (snap) => {
        const projs = snap.docs.map(d => ({ id: d.id, ...d.data() } as Project));
        setProjects(projs);
        if (projs.length > 0 && !selectedProjectId) {
          setSelectedProjectId(projs[0].id);
        }
        setLoading(false);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'projects')
    );

    const unsubCatalog = onSnapshot(
      collection(db, 'catalog'),
      (snap) => setCatalog(snap.docs.map(d => ({ id: d.id, ...d.data() } as CatalogItem))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'catalog')
    );

    const unsubSettings = onSnapshot(
      doc(db, 'settings', user.uid),
      (snap) => {
        if (snap.exists()) setSettings(snap.data() as Settings);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `settings/${user.uid}`)
    );

    // Suppliers
    const unsubSuppliers = onSnapshot(
      query(collection(db, 'suppliers'), where('createdBy', '==', user.uid)),
      (snapshot) => {
        setSuppliers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier)));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'suppliers')
    );

    return () => {
      unsubClients();
      unsubProjects();
      unsubCatalog();
      unsubSuppliers();
      unsubSettings();
    };
  }, [user]);

  const selectedProject = useMemo(() => projects.find(p => p.id === selectedProjectId), [projects, selectedProjectId]);
  const pricingResult = useMemo(() => selectedProject ? calculatePricing(selectedProject, catalog) : null, [selectedProject, catalog]);

  const handleAddClient = async (formData: any) => {
    if (!user) return;
    const newClient: Omit<Client, 'id'> = {
      ...formData,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: user.uid
    };
    try {
      await addDoc(collection(db, 'clients'), newClient);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'clients');
    }
  };

  const handleRemoveClient = async (id: string) => {
    if (!confirm('Είστε σίγουροι ότι θέλετε να διαγράψετε αυτόν τον πελάτη;')) return;
    try {
      await deleteDoc(doc(db, 'clients', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `clients/${id}`);
    }
  };

  const handleAddSupplier = async (formData: any) => {
    if (!user) return;
    const newSupplier: Omit<Supplier, 'id'> = {
      ...formData,
      createdAt: new Date().toISOString(),
      createdBy: user.uid
    };
    try {
      await addDoc(collection(db, 'suppliers'), newSupplier);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'suppliers');
    }
  };

  const handleRemoveSupplier = async (id: string) => {
    if (!confirm('Είστε σίγουροι ότι θέλετε να διαγράψετε αυτόν τον προμηθευτή;')) return;
    try {
      await deleteDoc(doc(db, 'suppliers', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `suppliers/${id}`);
    }
  };

  const handleCreateProject = async () => {
    if (!user) return;
    try {
      const newProj: Partial<Project> = {
        code: `PRJ-${Date.now().toString().slice(-6)}`,
        title: `Νέο Έργο ${projects.length + 1}`,
        clientId: clients[0]?.id || 'default',
        address: '',
        date: new Date().toISOString().split('T')[0],
        status: 'premeasure',
        windows: [],
        kmWins: [],
        payments: [],
        invoices: [],
        extras: [],
        notes: '',
        agreement: { net: 0, vatPct: 24, total: 0, deposit: 0, discount: 0 },
        payPlan: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: user.uid
      };
      const docRef = await addDoc(collection(db, 'projects'), newProj);
      setSelectedProjectId(docRef.id);
      setPage('pricing');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'projects');
    }
  };

  const handleAddWindow = async () => {
    if (!selectedProject) return;
    const newWindow: WindowItem = {
      id: Math.random().toString(36).substr(2, 9),
      type: 'ΑΝΟΙΓΟΜΕΝΟ',
      typology: 'ΜΟΝΟΦΥΛΛΟ',
      series: 'EOS60',
      width: '1000',
      height: '1000',
      quantity: 1,
      glass: '4+16+4',
      color: 'Λευκό RAL9016',
      rolo: '—',
      kanali: '—',
      motor: '—',
      anoigma: '—',
      prebazi: 'none',
      pos: ((selectedProject.windows?.length || 0) + 1).toString()
    };
    try {
      await updateDoc(doc(db, 'projects', selectedProject.id), {
        windows: [...(selectedProject.windows || []), newWindow],
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `projects/${selectedProject.id}`);
    }
  };

  const handleRemoveWindow = async (windowId: string) => {
    if (!selectedProject) return;
    const newWindows = (selectedProject.windows || []).filter(w => w.id !== windowId);
    try {
      await updateDoc(doc(db, 'projects', selectedProject.id), {
        windows: newWindows,
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `projects/${selectedProject.id}`);
    }
  };

  const handleUpdateWindow = async (windowId: string, updates: Partial<WindowItem>) => {
    if (!selectedProject) return;
    const newWindows = selectedProject.windows?.map(w => w.id === windowId ? { ...w, ...updates } : w) || [];
    try {
      await updateDoc(doc(db, 'projects', selectedProject.id), {
        windows: newWindows,
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `projects/${selectedProject.id}`);
    }
  };

  const handleUpdateProject = async (updates: Partial<Project>) => {
    if (!selectedProject) return;
    try {
      await updateDoc(doc(db, 'projects', selectedProject.id), {
        ...updates,
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `projects/${selectedProject.id}`);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const form = e.target as HTMLFormElement;
    const data = {
      company_name: (form.elements.namedItem('company_name') as HTMLInputElement).value,
      company_phone: (form.elements.namedItem('company_phone') as HTMLInputElement).value,
      company_email: (form.elements.namedItem('company_email') as HTMLInputElement).value,
      company_address: (form.elements.namedItem('company_address') as HTMLInputElement).value,
      updatedAt: new Date().toISOString()
    };
    try {
      await setDoc(doc(db, 'settings', user.uid), data);
      alert('Οι ρυθμίσεις αποθηκεύτηκαν!');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `settings/${user.uid}`);
    }
  };

  if (!authReady) return <div className="min-h-screen bg-[#22262d] flex items-center justify-center text-[#9a9590]">Αρχικοποίηση...</div>;

  if (!user) {
    return (
      <div className="min-h-screen bg-[#22262d] flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-[#333a42] border border-[#3e454f] rounded-3xl p-10 max-w-md w-full shadow-2xl text-center"
        >
          <div className="text-4xl font-black text-[#e8e4de] mb-2 tracking-tighter">
            Flow<span className="text-[#c17f4e]">OS</span>
          </div>
          <p className="text-[#9a9590] mb-8 text-sm">Σύνδεση στο σύστημα διαχείρισης έργων</p>
          
          {authError && (
            <div className="mb-6 p-4 bg-[#c0606022] border border-[#c0606044] rounded-xl text-[#c06060] text-xs font-bold">
              {authError}
            </div>
          )}

          <Button onClick={handleSignIn} className="w-full py-4 text-base">
            <img src="https://www.google.com/favicon.ico" className="w-5 h-5" alt="" />
            Σύνδεση με Google
          </Button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#22262d] text-[#e8e4de]">
      <Sidebar activePage={page} setPage={setPage} user={user} />

      <main className="flex-1 p-8 overflow-auto">
        <AnimatePresence mode="wait">
          {page === 'dashboard' && (
            <motion.section 
              key="dashboard"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
            >
              <div className="flex justify-between items-start mb-8">
                <div>
                  <h1 className="text-4xl font-black tracking-tight mb-2">Dashboard</h1>
                  <p className="text-[#9a9590] text-sm">Γρήγορη εικόνα έργων, πελατών και προσφορών</p>
                </div>
                <Button variant="secondary" onClick={() => window.location.reload()}>
                  <RefreshCw size={16} />
                  Ανανέωση
                </Button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
                <MiniCard label="Έργα" value={projects.length} icon={Briefcase} />
                <MiniCard label="Πελάτες" value={clients.length} icon={UserIcon} />
                <MiniCard label="Επιλεγμένο Έργο" value={selectedProject?.title || '—'} colorClass="text-[#c17f4e] text-lg" />
                <MiniCard label="Σύνολο Προσφοράς" value={pricingResult ? eur(pricingResult.total) : '0.00 €'} colorClass="text-[#4caf82]" />
                <MiniCard label="Εταιρεία" value={settings?.company_name || '—'} colorClass="text-sm" />
              </div>

              <Card title="Πρόσφατα Έργα" actions={<Button onClick={handleCreateProject}><Plus size={16} /> Νέο Έργο</Button>}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="text-[10px] uppercase tracking-widest text-[#666b72] border-b border-[#3e454f]">
                        <th className="pb-4 font-bold">Τίτλος</th>
                        <th className="pb-4 font-bold">Πελάτης</th>
                        <th className="pb-4 font-bold">Ημερομηνία</th>
                        <th className="pb-4 font-bold text-right">Ενέργεια</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#3e454f]">
                      {projects.map(p => (
                        <tr key={p.id} className="group hover:bg-[#2d3239] transition-colors">
                          <td className="py-4 font-bold text-sm">{p.title}</td>
                          <td className="py-4 text-sm text-[#9a9590]">{clients.find(c => c.id === p.clientId)?.name || '—'}</td>
                          <td className="py-4 text-xs text-[#666b72]">{new Date(p.createdAt).toLocaleDateString()}</td>
                          <td className="py-4 text-right">
                            <Button variant="ghost" onClick={() => { setSelectedProjectId(p.id); setPage('pricing'); }}>
                              Άνοιγμα <ChevronRight size={14} />
                            </Button>
                          </td>
                        </tr>
                      ))}
                      {projects.length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-8 text-center text-[#666b72] italic">Δεν βρέθηκαν έργα</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </motion.section>
          )}

          {page === 'projects' && (
            <motion.section 
              key="projects"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
            >
              <div className="flex justify-between items-start mb-8">
                <div>
                  <h1 className="text-4xl font-black tracking-tight mb-2">Έργα</h1>
                  <p className="text-[#9a9590] text-sm">Διαχείριση και επιλογή έργων</p>
                </div>
                <Button onClick={handleCreateProject}><Plus size={16} /> Νέο Έργο</Button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2">
                  <Card title="Λίστα Έργων">
                    <div className="space-y-3">
                      {projects.map(p => (
                        <div 
                          key={p.id} 
                          onClick={() => setSelectedProjectId(p.id)}
                          className={cn(
                            "flex items-center justify-between p-4 rounded-xl border transition-all cursor-pointer",
                            selectedProjectId === p.id 
                              ? "bg-[#c17f4e11] border-[#c17f4e] shadow-lg" 
                              : "bg-[#2d3239] border-[#3e454f] hover:border-[#666b72]"
                          )}
                        >
                          <div>
                            <div className="font-bold text-[#e8e4de]">{p.title}</div>
                            <div className="text-xs text-[#9a9590] mt-1">
                              {clients.find(c => c.id === p.clientId)?.name || 'Άγνωστος Πελάτης'}
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="text-[10px] text-[#666b72] font-mono">{new Date(p.createdAt).toLocaleDateString()}</div>
                            <Button variant="ghost" size="sm" onClick={(e: any) => { e.stopPropagation(); setSelectedProjectId(p.id); setPage('pricing'); }}>
                              Workspace
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </Card>
                </div>
                
                <div>
                  <Card title="Πρόσφατοι Πελάτες">
                    <div className="space-y-3">
                      {clients.slice(0, 5).map(c => (
                        <div key={c.id} className="p-3 bg-[#2d3239] rounded-lg border border-[#3e454f]">
                          <div className="font-bold text-sm">{c.name}</div>
                          <div className="text-[10px] text-[#9a9590] flex items-center gap-1 mt-1">
                            <Phone size={10} /> {c.phone || '—'}
                          </div>
                        </div>
                      ))}
                      <Button variant="secondary" className="w-full text-xs py-2" onClick={() => setPage('clients')}>
                        <Plus size={14} /> Όλοι οι Πελάτες
                      </Button>
                    </div>
                  </Card>
                </div>
              </div>
            </motion.section>
          )}

          {page === 'clients' && (
            <ClientsPage 
              clients={clients} 
              onAddClient={handleAddClient} 
              onRemoveClient={handleRemoveClient} 
            />
          )}

          {page === 'suppliers' && (
            <SuppliersPage 
              suppliers={suppliers} 
              onAddSupplier={handleAddSupplier} 
              onRemoveSupplier={handleRemoveSupplier} 
            />
          )}

          {page === 'pricing' && (
            <div className="space-y-6">
              <div className="flex justify-between items-center bg-[#333a42] p-4 rounded-2xl border border-[#3e454f]">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-[#c17f4e22] flex items-center justify-center text-[#c17f4e]">
                    <Calculator size={20} />
                  </div>
                  <div>
                    <h2 className="text-xl font-black tracking-tight text-[#e8e4de]">Workspace</h2>
                    <div className="text-[10px] text-[#9a9590] uppercase tracking-widest font-bold">Project Management & Pricing</div>
                  </div>
                </div>
                <div className="flex gap-3">
                  <Select 
                    className="bg-[#22262d] border border-[#3e454f] rounded-xl px-4 py-2 text-sm text-[#e8e4de] outline-none min-w-[250px] mb-0"
                    value={selectedProjectId}
                    onChange={(e: any) => setSelectedProjectId(e.target.value)}
                  >
                    {projects.map(p => <option key={p.id} value={p.id}>{p.code} - {p.title}</option>)}
                  </Select>
                  <Button onClick={() => setPage('projects')} variant="secondary" size="sm">
                    <Plus size={14} /> Νέο Έργο
                  </Button>
                </div>
              </div>

              {selectedProject ? (
                <div className="space-y-6">
                  <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
                    {TABS.map(tab => (
                      <button
                        key={tab.id}
                        onClick={() => setWorkspaceTab(tab.id)}
                        className={cn(
                          "flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap",
                          workspaceTab === tab.id 
                            ? "bg-[#c17f4e] text-white shadow-lg shadow-[#c17f4e33]" 
                            : "bg-[#2d3239] text-[#9a9590] border border-[#3e454f] hover:bg-[#333a42]"
                        )}
                      >
                        <tab.icon size={14} />
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <motion.div
                    key={workspaceTab}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    {workspaceTab === 'prometrisi' && <TabPrometrisi project={selectedProject} onUpdateWindow={handleUpdateWindow} onAddWindow={handleAddWindow} onRemoveWindow={handleRemoveWindow} />}
                    {workspaceTab === 'analysis' && <TabAnalysis project={selectedProject} pricing={pricingResult} />}
                    {workspaceTab === 'offer' && <TabOffer project={selectedProject} pricing={pricingResult} settings={settings} client={clients.find(c => c.id === selectedProject.clientId)} onUpdateProject={handleUpdateProject} />}
                    {workspaceTab === 'orders' && <TabOrders project={selectedProject} suppliers={suppliers} onUpdateProject={handleUpdateProject} />}
                    {workspaceTab === 'kyria' && <TabKyria project={selectedProject} onUpdateProject={handleUpdateProject} clients={clients} />}
                    {workspaceTab === 'payments' && <TabPayments project={selectedProject} onUpdateProject={handleUpdateProject} />}
                    {workspaceTab === 'invoices' && <TabInvoices project={selectedProject} onUpdateProject={handleUpdateProject} />}
                    {workspaceTab === 'extras' && <TabExtras project={selectedProject} onUpdateProject={handleUpdateProject} />}
                    {workspaceTab === 'ai' && <TabAIAssistant project={selectedProject} client={clients.find(c => c.id === selectedProject.clientId)} />}
                    {workspaceTab === 'agreement' && <TabAgreement project={selectedProject} client={clients.find(c => c.id === selectedProject.clientId)} settings={settings} pricing={pricingResult} />}
                  </motion.div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-24 bg-[#333a42] rounded-3xl border border-[#3e454f] border-dashed">
                  <Briefcase size={64} className="text-[#666b72] mb-6 opacity-20" />
                  <h3 className="text-xl font-bold text-[#e8e4de] mb-2">Δεν έχει επιλεγεί έργο</h3>
                  <p className="text-[#9a9590] mb-8">Επιλέξτε ένα έργο από τη λίστα ή δημιουργήστε ένα νέο για να ξεκινήσετε.</p>
                  <Button onClick={() => setPage('projects')}>Προβολή Έργων</Button>
                </div>
              )}
            </div>
          )}

          {page === 'allorders' && (
            <AllOrders 
              projects={projects} 
              standaloneOrders={standaloneOrders} 
              suppliers={suppliers} 
              clients={clients} 
              setPage={setPage} 
              setSelectedProjectId={setSelectedProjectId} 
            />
          )}

          {page === 'dbadmin' && (
            <DBAdmin 
              catalog={catalog} 
              setCatalog={setCatalog} 
            />
          )}

          {page === 'settings' && (
            <motion.section 
              key="settings"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
            >
              <div className="flex justify-between items-start mb-8">
                <div>
                  <h1 className="text-4xl font-black tracking-tight mb-2">Ρυθμίσεις</h1>
                  <p className="text-[#9a9590] text-sm">Στοιχεία εταιρείας και παραμετροποίηση</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <Card title="Στοιχεία Εταιρείας">
                  <form onSubmit={handleSaveSettings}>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <Input label="Επωνυμία" name="company_name" defaultValue={settings?.company_name} placeholder="π.χ. ALUSTRACTOR O.E." />
                      <Input label="Τηλέφωνο" name="company_phone" defaultValue={settings?.company_phone} placeholder="210..." />
                      <Input label="Email" name="company_email" defaultValue={settings?.company_email} placeholder="info@..." />
                      <Input label="Διεύθυνση" name="company_address" defaultValue={settings?.company_address} placeholder="Αθήνα..." />
                    </div>
                    <div className="mt-6">
                      <Button type="submit" variant="success" className="w-full">
                        <Save size={16} /> Αποθήκευση Ρυθμίσεων
                      </Button>
                    </div>
                  </form>
                </Card>

                <Card title="Κατάλογος & Σύστημα">
                  <div className="space-y-4">
                    <div className="flex justify-between items-center p-4 bg-[#2d3239] rounded-xl border border-[#3e454f]">
                      <div>
                        <div className="font-bold text-sm">Είδη Καταλόγου</div>
                        <div className="text-xs text-[#9a9590]">{(catalog?.length || 0)} καταχωρήσεις</div>
                      </div>
                      <Button variant="ghost" size="sm">Διαχείριση</Button>
                    </div>
                    <div className="flex justify-between items-center p-4 bg-[#2d3239] rounded-xl border border-[#3e454f]">
                      <div>
                        <div className="font-bold text-sm">Βάση Δεδομένων</div>
                        <div className="text-xs text-[#9a9590]">Firestore Cloud</div>
                      </div>
                      <div className="text-[10px] text-[#4caf82] font-bold uppercase tracking-widest">Online</div>
                    </div>
                  </div>
                </Card>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
