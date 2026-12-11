import { Link, NavLink } from "react-router-dom";

function Navbar() {
  const navLinkClass = ({ isActive }) =>
    `transition-colors duration-200 ${
      isActive
        ? "text-pink-400 font-semibold"
        : "text-slate-300 hover:text-white"
    }`;

  return (
    <nav className="border-b border-slate-800 bg-slate-950">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">

        {/* Logo */}
        <Link to="/" className="text-2xl font-bold tracking-wide text-white">
          Codex<span className="text-pink-500">Love</span>
        </Link>

        {/* Navigation Links */}
        <div className="flex items-center gap-8 text-sm">
          <NavLink to="/" end className={navLinkClass}>
            Home
          </NavLink>

          <NavLink to="/problems" className={navLinkClass}>
            Problems
          </NavLink>

          <NavLink to="/dashboard" className={navLinkClass}>
            Dashboard
          </NavLink>

          <NavLink
            to="/login"
            className="rounded-lg border border-slate-700 px-4 py-2 text-slate-200 transition hover:border-pink-500 hover:text-pink-400"
          >
            Login
          </NavLink>

          <NavLink
            to="/register"
            className="rounded-lg bg-pink-600 px-4 py-2 font-semibold text-white transition hover:bg-pink-700"
          >
            Sign Up
          </NavLink>
        </div>
      </div>
    </nav>
  );
}

export default Navbar;