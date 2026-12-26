import { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext.jsx";
import api from "../../services/api.js";

function BookmarkButton({ problemId, className = "" }) {
  const { isAuthenticated, loading: authLoading } = useAuth();

  const [bookmarked, setBookmarked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const checkBookmark = async () => {
      if (authLoading) return;

      if (!isAuthenticated || !problemId) {
        setChecking(false);
        setBookmarked(false);
        return;
      }

      try {
        const response = await api("/bookmarks?limit=50");

        if (active) {
          setBookmarked(
            response.data.bookmarks.some(
              (item) => item.problem?._id === problemId
            )
          );
        }
      } catch {
        if (active) setError("Unable to check bookmark status.");
      } finally {
        if (active) setChecking(false);
      }
    };

    setChecking(true);
    checkBookmark();

    return () => {
      active = false;
    };
  }, [problemId, isAuthenticated, authLoading]);

  const toggleBookmark = async () => {
    if (!isAuthenticated) {
      setError("Please log in to bookmark problems.");
      return;
    }

    try {
      setLoading(true);
      setError("");

      if (bookmarked) {
        await api(`/bookmarks/problems/${problemId}`, {
          method: "DELETE",
        });

        setBookmarked(false);
      } else {
        await api(`/bookmarks/problems/${problemId}`, {
          method: "POST",
        });

        setBookmarked(true);
      }
    } catch (err) {
      setError(err.message || "Bookmark operation failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={className}>
      <button
        type="button"
        onClick={toggleBookmark}
        disabled={loading || checking || authLoading}
        className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-pink-500 hover:text-pink-400 disabled:opacity-50"
      >
        {checking
          ? "Checking..."
          : loading
            ? "Saving..."
            : bookmarked
              ? "★ Bookmarked"
              : "☆ Bookmark"}
      </button>

      {error && (
        <p className="mt-1 text-xs text-red-400">{error}</p>
      )}
    </div>
  );
}

export default BookmarkButton;