import type { Metadata } from "next";
import "@fontsource/public-sans/400.css";
import "@fontsource/public-sans/600.css";
import "@fontsource/source-serif-4/400.css";
import "@fontsource/source-serif-4/600.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Workorder AI",
  description: "Photo-to-work-order desk for Boston Public Schools facilities. Demo at Josiah Quincy Elementary.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <a className="brand" href="/">
            Workorder AI
          </a>
          <nav>
            <a href="/report?building=BPS-123&room=214">Report</a>
            <a href="/admin?building=BPS-123">Facilities desk</a>
          </nav>
        </header>
        {children}
        <footer className="footer wrap">
          <span>
            <span className="chip pub">Public</span> Massachusetts procurement statutes
          </span>
          <span>
            <span className="chip der">Derived</span> school buildings, coordinates, enrollment
          </span>
          <span>
            <span className="chip sim">Simulated</span> work orders, systems, vendor calls, campaign estimates
          </span>
        </footer>
      </body>
    </html>
  );
}
