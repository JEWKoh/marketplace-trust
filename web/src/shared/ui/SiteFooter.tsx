import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="page-width">
        <p>This is a demo. No real payments.</p>
        <ul className="footer-links">
          <li>
            <Link href="/about">About this demo</Link>
          </li>
          <li>
            <Link href="/limitations">Limitations</Link>
          </li>
          <li>
            <Link href="/attribution">Data attribution</Link>
          </li>
        </ul>
      </div>
    </footer>
  );
}
