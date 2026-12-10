import type { Metadata } from "next";
import Link from "next/link";
import "@fontsource/big-shoulders-stencil-display/800";
import "@fontsource-variable/archivo/wdth";
import "@fontsource/jetbrains-mono/400";
import "./globals.css";

export const metadata: Metadata = {
  title: "Subsume: which term contains the other",
  description: "An API that tells you whether two terms mean the same, one is narrower or broader, or they are unrelated, in English, Spanish and Basque.",
};

function Mark() {
  // an open carton, drawn as line
  return (
    <svg width="34" height="30" viewBox="0 0 34 30" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 11h24v16H5z" />
      <path d="M5 11 1 5h12l4 6M29 11l4-6H21l-4 6" />
      <path d="M12 17h10" />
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
            <Link href="/map">Sort a catalog</Link>
            <Link href="/docs" className="wide">API docs</Link>
            <Link href="/product" className="wide">Product</Link>
            <Link href="/product#pricing" className="wide">Pricing</Link>
            <Link href="/account">Account</Link>
            <Link href="/product#start" className="navcta">Get a key</Link>
          </nav>
        </header>
        <main>{children}</main>
        <footer>
          <div className="wrap">
            <span>Subsume. Built on our SemEval-2027 Task 2 (DiCo-NLI) system.</span>
            <span><Link href="/terms">Terms</Link> · <Link href="/docs">API docs</Link> · <a href="/api/health">Status</a> · <Link href="/">Pitch game</Link></span>
          </div>
        </footer>
      </body>
    </html>
  );
}
