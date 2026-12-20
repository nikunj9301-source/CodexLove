
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api.js";

const LIMIT = 10;

function getVerdictClass(verdict) {
  if (verdict === "ACCEPTED") {
    return "bg-green-500/10 text-green-400 border-green-500/30";
  }

  if (verdict === "PENDING") {
    return "bg-yellow-500/10 text-yellow-400 border-yellow-500/30";
  }

  return "bg-red-500/10 text-red-400 border-red-500/30";
}

function formatDate(date) {
  return new Date(date).toLocaleString();
}

function SubmissionHistory() {
  const [submissions, setSubmissions] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let isActive = true;

    const fetchSubmissions = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await api(
          `/submissions/history?page=${page}&limit=${LIMIT}`
        );

        if (!isActive) return;

        setSubmissions(response.data.submissions || []);
        setPagination(response.data.pagination || null);
      } catch (err) {
        if (isActive) {
          setError(err.message || "Failed to fetch submission history.");
        }
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    };

    fetchSubmissions();

    return () => {
      isActive = false;
    };
  }, [page,retryCount]);

  return (
    <section className="min-h-[70vh] bg-slate-950 px-6 py-10 text-white">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8">
          <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-pink-500">
            Track your progress
          </p>

          <h1 className="text-3xl font-bold">
            My Submissions
          </h1>

          <p className="mt-2 text-slate-400">
            Review your previous code execution attempts and verdicts.
          </p>
        </div>

        {loading && (
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-slate-400">
            Loading submission history...
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-center">
            <p className="text-red-400">{error}</p>

            <button
              type="button"
           onClick={() => setRetryCount((count) => count + 1)}
              className="mt-4 rounded-lg border border-red-500/40 px-4 py-2 text-sm text-red-300 transition hover:bg-red-500/10"
            >
              Retry
            </button>
          </div>
        )}

        {!loading && !error && submissions.length === 0 && (
          <div className="rounded-xl border border-slate-800 bg-slate-900 px-6 py-16 text-center">
            <h2 className="text-xl font-semibold">
              No submissions yet
            </h2>

            <p className="mt-2 text-slate-400">
              Start solving problems to see your submission history here.
            </p>

            <Link
              to="/problems"
              className="mt-6 inline-block rounded-lg bg-pink-600 px-5 py-2.5 font-semibold transition hover:bg-pink-700"
            >
              Explore Problems
            </Link>
          </div>
        )}

        {!loading && !error && submissions.length > 0 && (
          <>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-400">
                {pagination?.totalSubmissions ?? 0} submissions found
              </p>

              <p className="text-sm text-slate-400">
                Page {pagination?.currentPage ?? page} of{" "}
                {pagination?.totalPages ?? 1}
              </p>
            </div>

            <div className="space-y-4">
              {submissions.map((submission) => (
                <article
                  key={submission.submissionId}
                  className="rounded-xl border border-slate-800 bg-slate-900 p-5 transition hover:border-slate-700"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <Link
                        to={`/problems/${submission.problemSlug}`}
                        className="text-lg font-semibold text-white transition hover:text-pink-400"
                      >
                        {submission.problemTitle}
                      </Link>

                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="rounded-md bg-slate-800 px-2 py-1">
                          {submission.mode === "submit" ? "Submit" : "Run"}
                        </span>

                        <span className="rounded-md bg-slate-800 px-2 py-1">
                          {submission.language}
                        </span>

                        <span>
                          {formatDate(submission.createdAt)}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`w-fit rounded-full border px-3 py-1 text-xs font-semibold ${getVerdictClass(
                        submission.verdict
                      )}`}
                    >
                      {submission.verdict.replaceAll("_", " ")}
                    </span>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-800 pt-4 sm:grid-cols-4">
                    <div>
                      <p className="text-xs text-slate-500">
                        Testcases passed
                      </p>
                      <p className="mt-1 font-semibold text-slate-200">
                        {submission.passedTestCases}/
                        {submission.totalTestCases}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">
                        Execution time
                      </p>
                      <p className="mt-1 font-semibold text-slate-200">
                        {Number(submission.executionTime || 0).toFixed(2)} ms
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">
                        Memory
                      </p>
                      <p className="mt-1 font-semibold text-slate-200">
                        {submission.memory || 0} KB
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">
                        Status
                      </p>
                      <p className="mt-1 font-semibold text-slate-200">
                        {submission.status}
                      </p>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <div className="mt-8 flex items-center justify-center gap-4">
              <button
                type="button"
                disabled={!pagination?.hasPreviousPage}
                onClick={() => setPage((current) => current - 1)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm transition hover:border-pink-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>

              <span className="text-sm text-slate-400">
                {pagination?.currentPage ?? page} /{" "}
                {pagination?.totalPages ?? 1}
              </span>

              <button
                type="button"
                disabled={!pagination?.hasNextPage}
                onClick={() => setPage((current) => current + 1)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm transition hover:border-pink-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

export default SubmissionHistory;
