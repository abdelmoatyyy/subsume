import type { Metadata } from "next";
import Link from "next/link";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Subsume: which term contains the other",
  description: "An API that tells you whether two terms mean the same, one is narrower or broader, or they are unrelated, in English, Spanish and Basque.",
};

function Mark() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
      <circle cx="11" cy="11" r="10" fill="none" stroke="var(--b)" strokeWidth="2" />
      <circle cx="9" cy="12" r="5" fill="var(--a)" />
    </svg>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="wrap nav">
          <Link href="/" className="wordmark"><Mark />Subsume</Link>
          <nav aria-label="Main">
            <Link href="/#uses" className="wide">Uses</Link>
            <Link href="/#api">API</Link>
            <Link href="/#pricing" className="wide">Pricing</Link>
            <Link href="/docs">Docs</Link>
          </nav>
        </header>
        <main>{children}</main>
        <footer>
          <div className="wrap">
            <span>Subsume. Built on our SemEval-2027 Task 2 (DiCo-NLI) system.</span>
            <span><Link href="/docs">API docs</Link> · <a href="/api/health">Status</a></span>
          </div>
        </footer>
      </body>
    </html>
  );
}
