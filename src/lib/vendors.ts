import type { Trade } from "./taxonomy";

/**
 * Pluggable quote desk. This build only ships a simulated roster.
 * A later phone or voice agent should implement QuoteProvider and be selected
 * with QUOTE_PROVIDER. It must not be wired to real numbers for the demo.
 */
export type Vendor = {
  id: string;
  name: string;
  address: string;
  /** Empty means the roster does not show the license this job needs. */
  licensedTrades: Trade[];
  /** False when the firm is not on the simulated prequalified list. */
  prequalified: boolean;
};

export type VendorQuote = {
  vendorId: string;
  vendorName: string;
  address: string;
  amountUsd: number;
  quotedOn: string;
  responded: boolean;
  responsible: boolean;
  responsibilityNote: string;
  simulated: true;
};

export type SolicitInput = {
  workOrderId: string;
  trade: Trade;
  scope: string;
  estimateUsd: number;
  licensedJob: boolean;
  quotedOn: string;
};

export type SolicitationDraft = {
  providerId: string;
  simulated: boolean;
  label: string;
  solicited: Vendor[];
  quotes: VendorQuote[];
};

export interface QuoteProvider {
  readonly id: string;
  readonly simulated: boolean;
  readonly label: string;
  solicit(input: SolicitInput): SolicitationDraft;
}

export const SIMULATED_VENDORS: Vendor[] = [
  {
    id: "harbor",
    name: "Harbor & Heat Mechanical",
    address: "400 Atlantic Ave, Boston, MA 02110",
    licensedTrades: ["HVAC", "Plumbing", "Roofing"],
    prequalified: true,
  },
  {
    id: "south-cove",
    name: "South Cove Building Co.",
    address: "88 Kneeland St, Boston, MA 02111",
    licensedTrades: ["Electrical", "Carpentry", "Roofing", "Grounds"],
    prequalified: true,
  },
  {
    id: "bay-lift",
    name: "Bay State Lift Co.",
    address: "25 Drydock Ave, Boston, MA 02210",
    licensedTrades: ["Elevator", "Life safety"],
    prequalified: true,
  },
  {
    id: "low-bid",
    name: "Low Bid Facilities LLC",
    address: "1 Example Wharf, Boston, MA 02127",
    licensedTrades: [],
    prequalified: false,
  },
];

const FACTOR: Record<string, number> = {
  "low-bid": 0.88,
  harbor: 0.97,
  "south-cove": 1.08,
  "bay-lift": 1.12,
};

function round50(amount: number): number {
  return Math.max(50, Math.round(amount / 50) * 50);
}

/** Same price the simulated roster returns, so a scripted call matches the quote card. */
export function quoteAmount(vendorId: string, estimateUsd: number): number {
  return round50(estimateUsd * (FACTOR[vendorId] ?? 1));
}

function pickRoster(trade: Trade, licensedJob: boolean): Vendor[] {
  const low = SIMULATED_VENDORS.find((vendor) => vendor.id === "low-bid")!;
  if (licensedJob && (trade === "Elevator" || trade === "Life safety")) {
    const bay = SIMULATED_VENDORS.find((vendor) => vendor.id === "bay-lift")!;
    const south = SIMULATED_VENDORS.find((vendor) => vendor.id === "south-cove")!;
    return [bay, south, low];
  }
  const harbor = SIMULATED_VENDORS.find((vendor) => vendor.id === "harbor")!;
  const south = SIMULATED_VENDORS.find((vendor) => vendor.id === "south-cove")!;
  return [harbor, south, low];
}

function isResponsible(vendor: Vendor, trade: Trade, licensedJob: boolean): { ok: boolean; note: string } {
  if (!vendor.prequalified) {
    return {
      ok: false,
      note: "Not on the simulated prequalified list. A lower price does not make this firm responsible.",
    };
  }
  if (licensedJob && !vendor.licensedTrades.includes(trade)) {
    return {
      ok: false,
      note: `No ${trade.toLowerCase()} license on the simulated roster.`,
    };
  }
  return { ok: true, note: "Prequalified on the simulated roster for this trade." };
}

export const simulatedRoster: QuoteProvider = {
  id: "simulated-roster",
  simulated: true,
  label: "Simulated vendor roster (no calls placed)",
  solicit(input: SolicitInput): SolicitationDraft {
    const solicited = pickRoster(input.trade, input.licensedJob);
    const quotes: VendorQuote[] = solicited.map((vendor) => {
      const responsibility = isResponsible(vendor, input.trade, input.licensedJob);
      return {
        vendorId: vendor.id,
        vendorName: vendor.name,
        address: vendor.address,
        amountUsd: quoteAmount(vendor.id, input.estimateUsd),
        quotedOn: input.quotedOn,
        responded: true,
        responsible: responsibility.ok,
        responsibilityNote: responsibility.note,
        simulated: true,
      };
    });
    return {
      providerId: this.id,
      simulated: true,
      label: this.label,
      solicited,
      quotes,
    };
  },
};

export function getQuoteProvider(id = process.env.QUOTE_PROVIDER ?? "simulated"): QuoteProvider {
  if (id === "simulated" || id === "simulated-roster" || id === "") return simulatedRoster;
  throw new Error(
    `Quote provider "${id}" is not installed. This build will not contact real vendors. Use QUOTE_PROVIDER=simulated.`,
  );
}

/** Lowest price among firms marked responsible. Null when nobody qualifies. */
export function lowestResponsibleQuote(quotes: VendorQuote[]): VendorQuote | null {
  const eligible = quotes.filter((quote) => quote.responsible && quote.responded);
  if (eligible.length === 0) return null;
  return eligible.reduce((best, quote) => (quote.amountUsd < best.amountUsd ? quote : best));
}

export function lowestPriceQuote(quotes: VendorQuote[]): VendorQuote | null {
  const responded = quotes.filter((quote) => quote.responded);
  if (responded.length === 0) return null;
  return responded.reduce((best, quote) => (quote.amountUsd < best.amountUsd ? quote : best));
}
