import Link from "next/link";

export default function Frame({ children, nav = true }: { children: React.ReactNode; nav?: boolean }) {
  return (
    <div className="page">
      <header className="masthead">
        <Link href="/" className="wordmark">
          pulsar
        </Link>
        {nav && (
          <nav className="text-[0.95rem]" aria-label="Sections">
            <Link href="/#ecoutes">les écoutes</Link>
            <Link href="/#annees">les années</Link>
            <Link href="/#derniers">les derniers</Link>
          </nav>
        )}
      </header>
      {children}
      <footer className="colophon text-[0.95rem]">
        <span>Relevé depuis Spotify, par moi et pour moi.</span>
        <a href="https://github.com/Lainocs/pulsar" target="_blank" rel="noopener noreferrer">
          Le code est sur GitHub
        </a>
      </footer>
    </div>
  );
}
