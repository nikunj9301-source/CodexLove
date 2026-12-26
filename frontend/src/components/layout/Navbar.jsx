
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";

function Navbar() {
  const navigate = useNavigate();

  const { user, isAuthenticated, loading, logout } = useAuth();

  const navLinkClass = ({ isActive }) =>
    `transition-colors duration-200 ${
      isActive
        ? "text-pink-400 font-semibold"
        : "text-slate-300 hover:text-white"
    }`;

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error("Logout failed:", error.message);
    } finally {
      navigate("/", { replace: true });
    }
  };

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

          {!loading && isAuthenticated && (
            <NavLink to="/dashboard" className={navLinkClass}>
              Dashboard
            </NavLink>
          )}

          {!loading && isAuthenticated && (
  <NavLink to="/submissions" className={navLinkClass}>
    Submissions
  </NavLink>
)}

{!loading && isAuthenticated && (
  <NavLink to="/bookmarks" className={navLinkClass}>
    Bookmarks
  </NavLink>
)}

          {!loading && !isAuthenticated && (
            <>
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
            </>
          )}

          {!loading && isAuthenticated && (
            <>
              <span className="font-medium text-pink-400">
                {user?.fullName || user?.username}
              </span>

              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg border border-slate-700 px-4 py-2 text-slate-200 transition hover:border-red-500 hover:text-red-400"
              >
                Logout
              </button>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}

export default Navbar;
