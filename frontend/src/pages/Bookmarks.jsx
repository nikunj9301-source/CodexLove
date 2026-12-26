import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api.js";

function Bookmarks() {
  const [bookmarks, setBookmarks] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [difficulty, setDifficulty] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  const limit = 10;

  useEffect(() => {
    let active = true;

    const fetchBookmarks = async () => {
      try {
        setLoading(true);
        setError("");

        const params = new URLSearchParams({
          page: String(page),
          limit: String(limit),
        });

        if (difficulty) {
          params.set("difficulty", difficulty);
        }

        const response = await api(`/bookmarks?${params}`);

        if (active) {
          setBookmarks(response.data.bookmarks);
          setPagination(response.data.pagination);
        }
      } catch (err) {
        if (active) {
          setError(err.message || "Failed to fetch bookmarks.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchBookmarks();

    return () => {
      active = false;
    };
  }, [page, difficulty, retry]);

  const handleRemove = async (problemId) => {
    try {
      await api(`/bookmarks/problems/${problemId}`, {
        method: "DELETE",
      });

      setBookmarks((previous) =>
        previous.filter(
          (item) => item.problem._id !== problemId
        )
      );

      setPagination((previous) =>
        previous
          ? {
              ...previous,
              totalBookmarks: Math.max(
                0,
                previous.totalBookmarks - 1
              ),
            }
          : previous
      );

      if (bookmarks.length === 1 && page > 1) {
        setPage((current) => current - 1);
      } else {
        setRetry((current) => current + 1);
      }
    } catch (err) {
      setError(err.message || "Failed to remove bookmark.");
    }
  };

  return (
    <section className="mx-auto min-h-[70vh] max-w-7xl px-6 py-12">
      <div className="mb-10">
        <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-pink-500">
          Your personal collection
        </p>

        <h1 className="text-3xl font-bold text-white md:text-4xl">
          My Bookmarks
        </h1>

        <p className="mt-3 text-slate-400">
          Keep track of problems you want to solve later.
        </p>
      </div>

      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-slate-400">
          {pagination
            ? `${pagination.totalBookmarks} saved problems`
            : "Loading bookmarks..."}
        </p>

        <select
          value={difficulty}
          onChange={(event) => {
            setDifficulty(event.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-white outline-none focus:border-pink-500"
        >
          <option value="">All Difficulties</option>
          <option value="Easy">Easy</option>
          <option value="Medium">Medium</option>
          <option value="Hard">Hard</option>
        </select>
      </div>

      {loading && (
        <p className="py-12 text-center text-slate-400">
          Loading bookmarks...
        </p>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-red-900 bg-red-950/30 p-6 text-center">
          <p className="text-red-400">{error}</p>

          <button
            type="button"
            onClick={() => setRetry((current) => current + 1)}
            className="mt-4 text-pink-400 hover:text-pink-300"
          >
            Retry
          </button>
        </div>
      )}

      {!loading && !error && bookmarks.length === 0 && (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-12 text-center">
          <h2 className="text-xl font-semibold text-white">
            No bookmarked problems yet
          </h2>

          <p className="mt-2 text-slate-400">
            Save problems from the problem library to find them here.
          </p>

          <Link
            to="/problems"
            className="mt-6 inline-block rounded-lg bg-pink-600 px-5 py-3 font-semibold text-white hover:bg-pink-500"
          >
            Explore Problems
          </Link>
        </div>
      )}

      {!loading && !error && bookmarks.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-800">
          {bookmarks.map((bookmark) => {
            const problem = bookmark.problem;

            return (
              <div
                key={bookmark._id}
                className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 bg-slate-950 px-6 py-5 last:border-b-0 hover:bg-slate-900"
              >
                <div>
                  <Link
                    to={`/problems/${problem.slug}`}
                    className="font-semibold text-white hover:text-pink-400"
                  >
                    {problem.title}
                  </Link>

                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <span
                      className={`text-sm ${
                        problem.difficulty === "Easy"
                          ? "text-green-400"
                          : problem.difficulty === "Medium"
                            ? "text-yellow-400"
                            : "text-red-400"
                      }`}
                    >
                      {problem.difficulty}
                    </span>

                    {problem.topics?.map((topic) => (
                      <span
                        key={topic}
                        className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300"
                      >
                        {topic}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <Link
                    to={`/problems/${problem.slug}`}
                    className="rounded-lg bg-pink-600 px-4 py-2 text-sm font-medium text-white hover:bg-pink-500"
                  >
                    Solve
                  </Link>

                  <button
                    type="button"
                    onClick={() => handleRemove(problem._id)}
                    className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:border-red-500 hover:text-red-400"
                  >
                    Remove
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!loading && !error && pagination?.totalPages > 1 && (
        <div className="mt-8 flex items-center justify-center gap-5">
          <button
            type="button"
            disabled={!pagination.hasPreviousPage}
            onClick={() => setPage((current) => current - 1)}
            className="rounded-lg border border-slate-700 px-5 py-2 text-white disabled:opacity-40"
          >
            Previous
          </button>

          <span className="text-sm text-slate-400">
            {pagination.currentPage} / {pagination.totalPages}
          </span>

          <button
            type="button"
            disabled={!pagination.hasNextPage}
            onClick={() => setPage((current) => current + 1)}
            className="rounded-lg border border-slate-700 px-5 py-2 text-white disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}

export default Bookmarks;