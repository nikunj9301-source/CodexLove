
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api.js";
import BookmarkButton from "../components/common/BookmarkButton.jsx";

function Problems() {
  const [problems, setProblems] = useState([]);
  const [pagination, setPagination] = useState(null);

  const [search, setSearch] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [topic, setTopic] = useState("");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const limit = 10;

  useEffect(() => {
    let isActive = true;

    const timer = setTimeout(async () => {
      try {
        setLoading(true);
        setError("");

        const params = new URLSearchParams({
          page: String(page),
          limit: String(limit),
        });

        if (search.trim()) {
          params.set("search", search.trim());
        }

        if (difficulty) {
          params.set("difficulty", difficulty);
        }

        if (topic.trim()) {
          params.set("topic", topic.trim());
        }

        const response = await api(`/problems?${params.toString()}`);

        if (isActive) {
          setProblems(response.data.problems);
          setPagination(response.data.pagination);
        }
      } catch (err) {
        if (isActive) {
          setError(err.message || "Failed to fetch problems.");
        }
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    }, 300);

    return () => {
      isActive = false;
      clearTimeout(timer);
    };
  }, [page, search, difficulty, topic , retryCount]);

  const handleSearchChange = (value) => {
    setSearch(value);
    setPage(1);
  };

  const handleDifficultyChange = (value) => {
    setDifficulty(value);
    setPage(1);
  };

  const handleTopicChange = (value) => {
    setTopic(value);
    setPage(1);
  };

  const clearFilters = () => {
    setSearch("");
    setDifficulty("");
    setTopic("");
    setPage(1);
  };

  return (
    <section className="mx-auto min-h-[70vh] max-w-7xl px-6 py-12">
      <div className="mb-10">
        <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-pink-500">
          Practice. Learn. Improve.
        </p>

        <h1 className="text-3xl font-bold text-white md:text-4xl">
          Explore Coding Problems
        </h1>

        <p className="mt-3 text-slate-400">
          Sharpen your programming skills with carefully curated problems.
        </p>
      </div>

      {/* Search and filters */}
      <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-4">
        <input
          type="text"
          value={search}
          onChange={(e) => handleSearchChange(e.target.value)}
          placeholder="Search problems..."
          className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-white outline-none focus:border-pink-500"
        />

        <select
          value={difficulty}
          onChange={(e) => handleDifficultyChange(e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-white outline-none focus:border-pink-500"
        >
          <option value="">All Difficulties</option>
          <option value="Easy">Easy</option>
          <option value="Medium">Medium</option>
          <option value="Hard">Hard</option>
        </select>

        <input
          type="text"
          value={topic}
          onChange={(e) => handleTopicChange(e.target.value)}
          placeholder="Filter by topic (e.g. Array)"
          className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-white outline-none focus:border-pink-500"
        />

        <button
          type="button"
          onClick={clearFilters}
          className="rounded-lg border border-slate-700 px-4 py-3 font-medium text-slate-300 transition-colors hover:border-pink-500 hover:text-pink-400"
        >
          Clear Filters
        </button>
      </div>

      {/* Results information */}
      <div className="mb-5 flex items-center justify-between">
        <p className="text-sm text-slate-400">
          {pagination
            ? `${pagination.totalProblems} problems found`
            : "Loading results..."}
        </p>

        {pagination && (
          <p className="text-sm text-slate-400">
            Page {pagination.currentPage} of {pagination.totalPages}
          </p>
        )}
      </div>

      {/* Loading */}
      {loading && (
        <div className="py-16 text-center">
          <p className="text-slate-400">Loading problems...</p>
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <div className="rounded-xl border border-red-900 bg-red-950/30 p-8 text-center">
          <p className="text-red-400">{error}</p>
          <button
            type="button"
           onClick={() => setRetryCount((count) => count + 1)}
            className="mt-4 text-sm text-pink-400 hover:text-pink-300"
          >
            Retry
          </button>
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && problems.length === 0 && (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-10 text-center">
          <h2 className="text-xl font-semibold text-white">
            No problems found
          </h2>
          <p className="mt-2 text-slate-400">
            Try changing your search or filters.
          </p>
        </div>
      )}

      {/* Problems table */}
      {!loading && !error && problems.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-800">
          <div className="min-w-[650px]">
            <div className="grid grid-cols-12 gap-4 border-b border-slate-800 bg-slate-900 px-6 py-4 text-sm font-semibold text-slate-400">
              <div className="col-span-1">#</div>
              <div className="col-span-5">Title</div>
              <div className="col-span-2">Difficulty</div>
              <div className="col-span-4">Topics</div>
            </div>

            {problems.map((problem, index) => (
              <div
                key={problem._id}
                className="grid grid-cols-12 items-center gap-4 border-b border-slate-800 bg-slate-950 px-6 py-5 transition-colors last:border-b-0 hover:bg-slate-900"
              >
                <div className="col-span-1 text-sm text-slate-500">
                  {(page - 1) * limit + index + 1}
                </div>

                <div className="col-span-5 flex flex-wrap items-center justify-between gap-3">
  <Link
    to={`/problems/${problem.slug}`}
    className="font-medium text-white transition-colors hover:text-pink-400"
  >
    {problem.title}
  </Link>

  <BookmarkButton problemId={problem._id} />
</div>

                <div className="col-span-2">
                  <span
                    className={`text-sm font-medium ${
                      problem.difficulty === "Easy"
                        ? "text-green-400"
                        : problem.difficulty === "Medium"
                          ? "text-yellow-400"
                          : "text-red-400"
                    }`}
                  >
                    {problem.difficulty}
                  </span>
                </div>

                <div className="col-span-4 flex flex-wrap gap-2">
                  {problem.topics.map((item) => (
                    <span
                      key={item}
                      className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pagination */}
      {!loading && !error && pagination && pagination.totalPages > 0 && (
        <div className="mt-8 flex items-center justify-center gap-5">
          <button
            type="button"
            disabled={!pagination.hasPreviousPage}
            onClick={() => setPage((current) => current - 1)}
            className="rounded-lg border border-slate-700 px-5 py-2 text-sm text-white transition-colors hover:border-pink-500 disabled:cursor-not-allowed disabled:opacity-40"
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
            className="rounded-lg border border-slate-700 px-5 py-2 text-sm text-white transition-colors hover:border-pink-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}

export default Problems;
