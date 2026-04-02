export interface Client {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  category?: string;
  source?: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface WindowItem {
  id: string;
  pos?: string;
  no?: number;
  type: string;
  typology: string;
  series: string;
  width: string;
  height: string;
  quantity: number;
  glass: string;
  color: string;
  rolo: string;
  kanali: string;
  boxH?: string;
  motor: string;
  anoigma: string;
  prebazi: string;
  notes?: string;
  kasaCode?: string;
  fyloCode?: string;
}

export interface Payment {
  id: string;
  date: string;
  amount: number;
  method: string;
  notes?: string;
  net?: number;
  vat?: number;
}

export interface Invoice {
  id: string;
  number: string;
  date: string;
  amount: number;
  type: string;
  filename?: string;
}

export interface ExtraWork {
  id: string;
  date: string;
  description: string;
  amount: number;
  qty: number;
  method?: string;
  net?: number;
  vat?: number;
}

export interface Project {
  id: string;
  code: string;
  title: string;
  clientId: string;
  address: string;
  date: string;
  status: string;
  windows: WindowItem[];
  kmWins?: WindowItem[];
  payments: Payment[];
  invoices: Invoice[];
  extras: ExtraWork[];
  notes: string;
  agreement: {
    net: number;
    vatPct: number;
    total?: number;
    deposit?: number;
    discount?: number;
  };
  payPlan: {
    id: string;
    stage: string;
    pct: number;
  }[];
  orders?: {
    id: string;
    code: string;
    type: string;
    supplierId: string;
    date: string;
    status: string;
    sentVia?: string;
    rows: any[];
  }[];
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface Supplier {
  id: string;
  name: string;
  contact: string;
  phone: string;
  email: string;
  viber?: string;
  type: string;
  address?: string;
  notes?: string;
  createdAt?: string;
  createdBy: string;
}

export interface CatalogItem {
  id: string;
  type: string;
  typology: string;
  series: string;
  pricePerSqm: number;
  laborPerSqm: number;
  createdBy: string;
}

export interface Settings {
  company_name: string;
  company_phone: string;
  company_email: string;
  company_address: string;
  updatedAt: string;
}

export interface PricingLine extends WindowItem {
  pricing: {
    materials: number;
    labor: number;
    transport: number;
    cost: number;
    clientPrice: number;
  };
}

export interface PricingResult {
  costTotal: number;
  subtotal: number;
  vat: number;
  total: number;
  profit: number;
  lines: PricingLine[];
}
