import { quoteAmount } from "./vendors";

/**
 * Pluggable phone agent. This build only scripts a simulated call.
 * A later voice agent can implement PhoneAgent and be selected the same way
 * as QuoteProvider. It must not dial real numbers.
 */
export type VendorCard = {
  id: string;
  name: string;
  address: string;
  trades: string;
  phone: string;
  miles: number;
  rating: number;
};

export type CallLine = { who: "Agent" | "Vendor"; line: string };

export type ScriptedCall = {
  vendorId: string;
  simulated: true;
  phone: string;
  transcript: CallLine[];
  amountUsd: number;
  earliestDate: string;
};

export interface PhoneAgent {
  readonly id: string;
  readonly simulated: true;
  readonly label: string;
  script(input: { vendorId: string; scope: string; estimateUsd: number; quotedOn: string }): ScriptedCall;
}

export const VENDOR_CARDS: Record<string, VendorCard> = {
  harbor: {
    id: "harbor",
    name: "Harbor & Heat Mechanical",
    address: "400 Atlantic Ave, Boston",
    trades: "HVAC, plumbing",
    phone: "(617) 555-0142",
    miles: 1.4,
    rating: 4.8,
  },
  "south-cove": {
    id: "south-cove",
    name: "South Cove Building Co.",
    address: "88 Kneeland St, Boston",
    trades: "Building repair",
    phone: "(617) 555-0194",
    miles: 0.3,
    rating: 4.6,
  },
  "bay-lift": {
    id: "bay-lift",
    name: "Bay State Lift Co.",
    address: "25 Drydock Ave, Boston",
    trades: "Elevator, life safety",
    phone: "(617) 555-0166",
    miles: 2.6,
    rating: 4.7,
  },
  "low-bid": {
    id: "low-bid",
    name: "Low Bid Facilities LLC",
    address: "1 Example Wharf, Boston",
    trades: "General",
    phone: "(617) 555-0108",
    miles: 3.2,
    rating: 3.4,
  },
};

const EARLIEST_DAYS: Record<string, number> = {
  harbor: 3,
  "south-cove": 5,
  "bay-lift": 4,
  "low-bid": 8,
};

function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function shortlist(trade: string, licensed: boolean): VendorCard[] {
  const ids =
    licensed && (trade === "Elevator" || trade === "Life safety")
      ? ["bay-lift", "south-cove", "low-bid"]
      : ["harbor", "south-cove", "low-bid"];
  return ids.map((id) => VENDOR_CARDS[id]);
}

export const simulatedPhone: PhoneAgent = {
  id: "simulated-phone",
  simulated: true,
  label: "Simulated phone agent. No number is dialed.",
  script(input): ScriptedCall {
    const card = VENDOR_CARDS[input.vendorId] ?? VENDOR_CARDS["low-bid"];
    const amountUsd = quoteAmount(card.id, input.estimateUsd);
    const earliestDate = addDays(input.quotedOn, EARLIEST_DAYS[card.id] ?? 6);
    return {
      vendorId: card.id,
      simulated: true,
      phone: card.phone,
      amountUsd,
      earliestDate,
      transcript: [
        { who: "Agent", line: `Josiah Quincy facilities. We need a written quote for ${input.scope}` },
        { who: "Vendor", line: `${card.name}. We can start ${earliestDate}. The price is $${amountUsd.toLocaleString("en-US")}.` },
        { who: "Agent", line: "Recorded. A person at the district will accept or decline. This call was simulated." },
      ],
    };
  },
};

export function getPhoneAgent(): PhoneAgent {
  return simulatedPhone;
}
