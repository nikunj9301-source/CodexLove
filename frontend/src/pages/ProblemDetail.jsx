
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../services/api.js";
import CodeEditor from "../components/editor/CodeEditor.jsx";

function ProblemDetail() {
  const { slug } = useParams();

  const [problem, setProblem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [code, setCode] = useState("");

  const [executionStatus, setExecutionStatus] = useState("idle");
  const [executionMode, setExecutionMode] = useState(null);
  const [executionResult, setExecutionResult] = useState(null);

  useEffect(() => {
    let isActive = true;

    const fetchProblem = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await api(`/problems/${slug}`);

        if (isActive) {
          setProblem(response.data);
          setCode(response.data.starterCode || "");
          setExecutionResult(null);
          setExecutionMode(null);
          setExecutionStatus("idle");
        }
      } catch (err) {
        if (isActive) {
          setError(err.message || "Failed to fetch problem.");
        }
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    };

    fetchProblem();

    return () => {
      isActive = false;
    };
  }, [slug]);

  const formatValue = (value) => {
    if (typeof value === "string") {
      return value;
    }

    return JSON.stringify(value, null, 2);
  };

  const handleExecution = (mode) => {
    setExecutionMode(mode);
    setExecutionStatus("completed");

    setExecutionResult({
      verdict: "NOT_EXECUTED",
      message:
        "Code execution will be available after Judge0 integration in Phase 5.",
    });
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-slate-400">Loading problem...</p>
      </div>
    );
  }

  if (error) {
    return (
      <section className="mx-auto max-w-5xl px-6 py-12">
        <p className="text-red-400">{error}</p>

        <Link
          to="/problems"
          className="mt-4 inline-block text-pink-400 hover:text-pink-300"
        >
          Back to Problems
        </Link>
      </section>
    );
  }

  if (!problem) {
    return null;
  }

  return (
    <section className="mx-auto max-w-5xl px-6 py-12">
      <Link
        to="/problems"
        className="mb-8 inline-block text-sm text-pink-400 hover:text-pink-300"
      >
        ← Back to Problems
      </Link>

      {/* Problem Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white">
          {problem.title}
        </h1>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className="rounded-full bg-green-500/10 px-3 py-1 text-sm text-green-400">
            {problem.difficulty}
          </span>

          {problem.topics?.map((item) => (
            <span
              key={item}
              className="rounded-full bg-slate-800 px-3 py-1 text-sm text-slate-300"
            >
              {item}
            </span>
          ))}
        </div>
      </div>

      <div className="space-y-8">
        {/* Description */}
        <div>
          <h2 className="mb-3 text-xl font-semibold text-white">
            Description
          </h2>

          <p className="whitespace-pre-line leading-7 text-slate-300">
            {problem.description}
          </p>
        </div>

        {/* Constraints */}
        <div>
          <h2 className="mb-3 text-xl font-semibold text-white">
            Constraints
          </h2>

          {Array.isArray(problem.constraints) ? (
            <ul className="list-inside list-disc space-y-2 text-slate-300">
              {problem.constraints.map((constraint, index) => (
                <li key={index}>{constraint}</li>
              ))}
            </ul>
          ) : (
            <p className="whitespace-pre-line text-slate-300">
              {problem.constraints}
            </p>
          )}
        </div>

        {/* Examples */}
        <div>
          <h2 className="mb-4 text-xl font-semibold text-white">
            Examples
          </h2>

          <div className="space-y-4">
            {problem.examples?.map((example, index) => (
              <div
                key={index}
                className="rounded-xl border border-slate-800 bg-slate-900 p-5"
              >
                <h3 className="mb-3 font-semibold text-white">
                  Example {index + 1}
                </h3>

                <p className="mb-2 text-sm text-slate-400">
                  Input
                </p>

                <pre className="mb-4 overflow-x-auto rounded-lg bg-slate-950 p-3 text-sm text-green-300">
                  {formatValue(example.input)}
                </pre>

                <p className="mb-2 text-sm text-slate-400">
                  Output
                </p>

                <pre className="mb-4 overflow-x-auto rounded-lg bg-slate-950 p-3 text-sm text-green-300">
                  {formatValue(example.output)}
                </pre>

                {example.explanation && (
                  <>
                    <p className="mb-2 text-sm text-slate-400">
                      Explanation
                    </p>

                    <p className="text-slate-300">
                      {example.explanation}
                    </p>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Function Information */}
        <div>
          <h2 className="mb-3 text-xl font-semibold text-white">
            Function Information
          </h2>

          <p className="mb-3 text-slate-300">
            Function name:{" "}
            <code className="text-pink-400">
              {problem.functionName}
            </code>
          </p>

          <p className="text-sm text-slate-400">
            Time limit: {problem.timeLimit}s | Memory limit:{" "}
            {problem.memoryLimit} MB
          </p>
        </div>

        {/* Code Editor */}
        <div>
          <h2 className="mb-3 text-xl font-semibold text-white">
            Code Editor
          </h2>

          <CodeEditor
            value={code}
            onChange={setCode}
          />

          {/* Run and Submit Buttons */}
          <div className="mt-4 flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={() => handleExecution("run")}
              disabled={executionStatus === "running"}
              className="rounded-lg border border-slate-700 px-6 py-2.5 font-medium text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Run
            </button>

            <button
              type="button"
              onClick={() => handleExecution("submit")}
              disabled={executionStatus === "running"}
              className="rounded-lg bg-pink-600 px-6 py-2.5 font-medium text-white transition hover:bg-pink-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Submit
            </button>
          </div>
        </div>

        {/* Test Results */}
        {executionResult && (
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-white">
                Test Results
              </h2>

              <span className="rounded-full bg-yellow-500/10 px-3 py-1 text-xs font-medium text-yellow-400">
                {executionResult.verdict}
              </span>
            </div>

            <p className="mb-2 text-sm text-slate-400">
              Action: {executionMode === "run" ? "Run" : "Submit"}
            </p>

            <p className="text-sm leading-6 text-slate-300">
              {executionResult.message}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

export default ProblemDetail;
