export const LIVE_KEY = "wo-live-tickets";
export const LIVE_CHANNEL = "workorder-ai";

export type LiveTicket = Record<string, unknown> & { id: string };

export function publishLive(ticket: LiveTicket) {
  if (typeof window === "undefined") return;
  const previous = readLive();
  const next = [ticket, ...previous.filter((item) => item.id !== ticket.id)].slice(0, 30);
  localStorage.setItem(LIVE_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent("wo-live", { detail: ticket }));
  try {
    const channel = new BroadcastChannel(LIVE_CHANNEL);
    channel.postMessage(ticket);
    channel.close();
  } catch {
    /* private mode */
  }
}

export function readLive(): LiveTicket[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(LIVE_KEY) || "[]") as LiveTicket[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
