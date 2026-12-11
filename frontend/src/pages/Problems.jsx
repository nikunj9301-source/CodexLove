
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api.js";

function Problems() {
  const [problems, setProblems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchProblems = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await api("/problems");

        setProblems(response.data.problems);
      } catch (err) {
        setError(err.message || "Failed to fetch problems.");
      } finally {
        setLoading(false);
      }
    };

    fetchProblems();
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-slate-400">Loading problems...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-7xl px-6 py-12">
        <p className="text-center text-red-400">{error}</p>
      </div>
    );
  }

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

      {problems.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-10 text-center">
          <h2 className="text-xl font-semibold text-white">
            No problems available
          </h2>
          <p className="mt-2 text-slate-400">
            Check back later for new coding challenges.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-800">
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
                {index + 1}
              </div>

              <div className="col-span-5">
                <Link
                  to={`/problems/${problem.slug}`}
                  className="font-medium text-white transition-colors hover:text-pink-400"
                >
                  {problem.title}
                </Link>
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
                {problem.topics.map((topic) => (
                  <span
                    key={topic}
                    className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300"
                  >
                    {topic}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default Problems;
