import { Link } from "react-router-dom";

function Footer() {
  return (
    <footer className="border-t border-slate-800 bg-slate-950 text-slate-400">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 py-6 sm:flex-row">

        <p className="text-sm">
          © {new Date().getFullYear()} CodexLove. All rights reserved.
        </p>

        <div className="flex gap-6 text-sm">
          <Link to="/" className="transition hover:text-pink-400">
            Home
          </Link>

          <Link to="/problems" className="transition hover:text-pink-400">
            Problems
          </Link>

          <a
            href="https://github.com/nikunj9301-source/CodexLove"
            target="_blank"
            rel="noopener noreferrer"
            className="transition hover:text-pink-400"
          >
            GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}

export default Footer;