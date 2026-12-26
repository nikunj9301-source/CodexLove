
import { useCallback, useEffect, useState } from "react";
import api from "../services/api.js";
import { useAuth } from "../context/AuthContext.jsx";

const VERDICT_COLORS = {
  ACCEPTED: "bg-emerald-500",
  WRONG_ANSWER: "bg-red-500",
  TLE: "bg-amber-500",
  TIME_LIMIT_EXCEEDED: "bg-amber-500",
  MEMORY_LIMIT_EXCEEDED: "bg-orange-500",
  RUNTIME_ERROR: "bg-purple-500",
  COMPILATION_ERROR: "bg-pink-500",
  INTERNAL_ERROR: "bg-gray-500",
};

const formatNumber = (value) =>
  Number(value || 0).toLocaleString("en-IN");

const formatDate = (date) => {
  const parsedDate = new Date(`${date}T00:00:00Z`);

  if (Number.isNaN(parsedDate.getTime())) return date;

  return parsedDate.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
};

function StatCard({ label, value, description }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-800">
      <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
        {label}
      </p>

      <p className="mt-3 text-3xl font-bold text-gray-900 dark:text-white">
        {value}
      </p>

      <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
        {description}
      </p>
    </div>
  );
}

function Dashboard() {
  const { user } = useAuth();

  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchAnalytics = useCallback(async () => {
    try {
      setError("");
      setLoading(true);

      const response = await api("/submissions/analytics");
      setAnalytics(response.data);
    } catch (err) {
      setError(err.message || "Unable to load dashboard analytics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const overview = analytics?.overview;
  const difficulty = analytics?.difficulty;
  const performance = analytics?.performance;
  const verdictDistribution = analytics?.verdictDistribution || {};
  const dailyActivity = analytics?.dailyActivity || [];

  const totalVerdicts = Object.values(verdictDistribution).reduce(
    (total, count) => total + Number(count || 0),
    0
  );

  const maximumDailySubmissions = Math.max(
    1,
    ...dailyActivity.map((day) => Number(day.submissions || 0))
  );

  const displayName =
    user?.fullName || user?.username || user?.name || "Developer";

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
          <p className="mt-4 text-sm text-gray-500 dark:text-gray-400">
            Loading your dashboard...
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 dark:border-red-900 dark:bg-red-950">
          <h2 className="text-lg font-semibold text-red-700 dark:text-red-300">
            Unable to load dashboard
          </h2>

          <p className="mt-2 text-sm text-red-600 dark:text-red-400">
            {error}
          </p>

          <button
            onClick={fetchAnalytics}
            className="mt-5 rounded-lg bg-red-600 px-5 py-2 text-sm font-medium text-white transition hover:bg-red-700"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (!analytics || !overview) {
    return (
      <div className="p-6 text-center text-gray-500 dark:text-gray-400">
        No dashboard data available.
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8 dark:bg-gray-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        {/* Header */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
              Dashboard
            </h1>

            <p className="mt-2 text-gray-600 dark:text-gray-400">
              Welcome back, {displayName}! Here's your coding progress.
            </p>
          </div>

          <button
            onClick={fetchAnalytics}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
          >
            Refresh analytics
          </button>
        </div>

        {/* Overview cards */}
        <section>
          <h2 className="mb-4 text-lg font-semibold text-gray-900 dark:text-white">
            Overview
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard
              label="Problems Solved"
              value={formatNumber(overview.problemsSolved)}
              description="Unique problems successfully solved"
            />

            <StatCard
              label="Total Submissions"
              value={formatNumber(overview.totalSubmissions)}
              description="Run and submit requests"
            />

            <StatCard
              label="Total Attempts"
              value={formatNumber(overview.totalAttempts)}
              description="Submission attempts"
            />

            <StatCard
              label="Accepted Submissions"
              value={formatNumber(overview.acceptedSubmissions)}
              description="Successfully accepted submissions"
            />

            <StatCard
              label="Acceptance Rate"
              value={`${Number(overview.acceptanceRate || 0).toFixed(2)}%`}
              description="Accepted submissions / completed attempts"
            />

            <StatCard
              label="Completed Attempts"
              value={formatNumber(overview.completedAttempts)}
              description="Attempts with completed execution"
            />
          </div>
        </section>

        {/* Performance */}
        <section className="mt-10">
          <h2 className="mb-4 text-lg font-semibold text-gray-900 dark:text-white">
            Execution Performance
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <StatCard
              label="Average Execution Time"
              value={`${Number(
                performance?.averageExecutionTime || 0
              ).toFixed(2)} ms`}
              description="Average execution time of completed submissions"
            />

            <StatCard
              label="Average Memory Usage"
              value={`${Number(
                performance?.averageMemory || 0
              ).toFixed(2)} MB`}
              description="Average measured memory consumption"
            />
          </div>
        </section>

        {/* Difficulty distribution */}
        <section className="mt-10">
          <h2 className="mb-4 text-lg font-semibold text-gray-900 dark:text-white">
            Problems Solved by Difficulty
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              {
                label: "Easy",
                value: difficulty?.Easy || 0,
                color: "bg-emerald-500",
                text: "text-emerald-600 dark:text-emerald-400",
              },
              {
                label: "Medium",
                value: difficulty?.Medium || 0,
                color: "bg-amber-500",
                text: "text-amber-600 dark:text-amber-400",
              },
              {
                label: "Hard",
                value: difficulty?.Hard || 0,
                color: "bg-red-500",
                text: "text-red-600 dark:text-red-400",
              },
            ].map((item) => {
              const solved = Number(item.value || 0);
              const total = Number(overview.problemsSolved || 0);

              const percentage =
                total > 0 ? (solved / total) * 100 : 0;

              return (
                <div
                  key={item.label}
                  className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-800"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-gray-700 dark:text-gray-300">
                      {item.label}
                    </span>

                    <span className={`text-2xl font-bold ${item.text}`}>
                      {formatNumber(solved)}
                    </span>
                  </div>

                  <div className="mt-4 h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
                    <div
                      className={`h-full rounded-full ${item.color}`}
                      style={{ width: `${percentage}%` }}
                    />
                  </div>

                  <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                    {percentage.toFixed(1)}% of solved problems
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Verdict distribution */}
        <section className="mt-10">
          <h2 className="mb-4 text-lg font-semibold text-gray-900 dark:text-white">
            Submission Verdicts
          </h2>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-800">
            {totalVerdicts === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">
                No submission verdicts available yet.
              </p>
            ) : (
              <>
                <div className="flex h-4 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
                  {Object.entries(verdictDistribution).map(
                    ([verdict, count]) => {
                      const percentage =
                        (Number(count || 0) / totalVerdicts) * 100;

                      return (
                        <div
                          key={verdict}
                          className={
                            VERDICT_COLORS[verdict] || "bg-gray-400"
                          }
                          style={{ width: `${percentage}%` }}
                          title={`${verdict}: ${count}`}
                        />
                      );
                    }
                  )}
                </div>

                <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {Object.entries(verdictDistribution).map(
                    ([verdict, count]) => (
                      <div
                        key={verdict}
                        className="flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-3 w-3 rounded-full ${
                              VERDICT_COLORS[verdict] || "bg-gray-400"
                            }`}
                          />

                          <span className="text-sm text-gray-600 dark:text-gray-300">
                            {verdict.replaceAll("_", " ")}
                          </span>
                        </div>

                        <span className="font-semibold text-gray-900 dark:text-white">
                          {formatNumber(count)}
                        </span>
                      </div>
                    )
                  )}
                </div>
              </>
            )}
          </div>
        </section>

        {/* Daily activity */}
        <section className="mt-10">
          <h2 className="mb-4 text-lg font-semibold text-gray-900 dark:text-white">
            Daily Submission Activity
          </h2>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-800">
            {dailyActivity.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">
                No daily activity data available.
              </p>
            ) : (
              <>
                <div className="flex h-56 items-end gap-1 overflow-x-auto pb-2">
                  {dailyActivity.map((day, index) => {
                    const count = Number(day.submissions || 0);

                    const height =
                      count > 0
                        ? Math.max(
                            5,
                            (count / maximumDailySubmissions) * 100
                          )
                        : 0;

                    return (
                      <div
                        key={day.date || index}
                        className="group flex h-full min-w-3 flex-1 flex-col items-center justify-end"
                        title={`${formatDate(day.date)}: ${count} submissions`}
                      >
                        <div className="mb-2 text-xs text-gray-500 opacity-0 transition group-hover:opacity-100">
                          {count}
                        </div>

                        <div
                          className={`w-full max-w-7 rounded-t-sm transition ${
                            count > 0
                              ? "bg-blue-500 hover:bg-blue-600"
                              : "bg-gray-100 dark:bg-gray-700"
                          }`}
                          style={{ height: `${height}%` }}
                        />
                      </div>
                    );
                  })}
                </div>

                <div className="mt-4 flex justify-between border-t border-gray-100 pt-3 text-xs text-gray-500 dark:border-gray-700 dark:text-gray-400">
                  <span>
                    {formatDate(dailyActivity[0].date)}
                  </span>

                  <span>Last 30 days</span>

                  <span>
                    {formatDate(
                      dailyActivity[dailyActivity.length - 1].date
                    )}
                  </span>
                </div>

                <p className="mt-4 text-xs text-gray-500 dark:text-gray-400">
                  Each bar represents the number of submissions on that day.
                  Hover over a bar to see its count.
                </p>
              </>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

export default Dashboard;
