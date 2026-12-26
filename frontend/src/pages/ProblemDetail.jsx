
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../services/api.js";
import CodeEditor from "../components/editor/CodeEditor.jsx";
import BookmarkButton from "../components/common/BookmarkButton.jsx";

function ProblemDetail() {
  const { slug } = useParams();

  const [problem, setProblem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [code, setCode] = useState("");

  const [executionStatus, setExecutionStatus] = useState("idle");
  const [executionMode, setExecutionMode] = useState(null);
  const [executionResult, setExecutionResult] = useState(null);
  const [submissionId, setSubmissionId] = useState(null);

  // Fetch problem details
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
          setSubmissionId(null);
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

  // Poll the backend for submission results
  useEffect(() => {
    if (!submissionId) return;

    let isActive = true;
    let timeoutId;
    let attempts = 0;

    const pollSubmission = async () => {
      try {
        const response = await api(`/submissions/${submissionId}`);

        if (!isActive) return;

        const result = response.data;

        setExecutionResult(result);
        setExecutionStatus(result.status);

        if (
          result.status === "COMPLETED" ||
          result.status === "FAILED"
        ) {
          return;
        }

        attempts += 1;

        if (attempts >= 120) {
          setExecutionStatus("POLLING_TIMEOUT");
          setExecutionResult((previous) => ({
            ...previous,
            message:
              "Execution is taking longer than expected. Your submission may still be processing. Check again later.",
          }));
          return;
        }

        timeoutId = setTimeout(pollSubmission, 1000);
      } catch (err) {
        if (!isActive) return;

        setExecutionStatus("ERROR");
        setExecutionResult((previous) => ({
          ...previous,
          message: err.message || "Failed to retrieve submission results.",
        }));
      }
    };

    pollSubmission();

    return () => {
      isActive = false;
      clearTimeout(timeoutId);
    };
  }, [submissionId]);

  const formatValue = (value) => {
    if (typeof value === "string") {
      return value;
    }

    return JSON.stringify(value, null, 2);
  };


  // Start Run or Submit execution
  const handleExecution = async (mode) => {
    if (!problem?._id) {
      setExecutionStatus("ERROR");
      setExecutionMode(mode);
      setExecutionResult({
        message: "Problem ID is missing. Please reload the problem.",
      });
      return;
    }

    if (!code.trim()) {
      setExecutionStatus("ERROR");
      setExecutionMode(mode);
      setExecutionResult({
        message: "Please write some code before running it.",
      });
      return;
    }

    try {
      setSubmissionId(null);
      setExecutionMode(mode);
      setExecutionStatus("QUEUED");
      setExecutionResult(null);

      const endpoint =
        mode === "submit"
          ? "/submissions/submit"
          : "/submissions/run";

      const response = await api(endpoint, {
        method: "POST",
        body: JSON.stringify({
          problemId: problem._id,
          sourceCode: code,
          language: "javascript",
        }),
      });

      setSubmissionId(response.data.submissionId);
      setExecutionStatus(response.data.status);
      setExecutionResult(response.data);
    } catch (err) {
      setExecutionStatus("ERROR");
      setExecutionResult({
        message:
          err.message ||
          `Failed to ${mode === "submit" ? "submit" : "run"} code.`,
      });
    }
  };


  const isExecuting =
    executionStatus === "QUEUED" ||
    executionStatus === "PROCESSING";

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

  if (!problem) return null;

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
       <div className="flex flex-wrap items-center justify-between gap-4">
  <h1 className="text-3xl font-bold text-white">
    {problem.title}
  </h1>

  <div className="flex items-center gap-3">
    <BookmarkButton problemId={problem._id} />

    <Link to={`/problems/${slug}/discussions`}>
      Discuss this problem →
    </Link>
  </div>
</div>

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

          <CodeEditor value={code} onChange={setCode} />

          <div className="mt-4 flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={() => handleExecution("run")}
              disabled={isExecuting}
              className="rounded-lg border border-slate-700 px-6 py-2.5 font-medium text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isExecuting ? "Running..." : "Run"}
            </button>

            <button
  type="button"
  onClick={() => handleExecution("submit")}
  disabled={isExecuting}
  className="rounded-lg bg-pink-600 px-6 py-2.5 font-medium text-white transition hover:bg-pink-500 disabled:cursor-not-allowed disabled:opacity-50"
>
  {isExecuting && executionMode === "submit"
    ? "Submitting..."
    : "Submit"}
</button>
          </div>
        </div>

        {/* Execution Results */}
        {executionResult && (
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-white">
                Test Results
              </h2>

              <span className="rounded-full bg-yellow-500/10 px-3 py-1 text-xs font-medium text-yellow-400">
                {executionResult.verdict || executionStatus}
              </span>
            </div>

           <p className="mb-3 text-sm text-slate-400">
  Action: {executionMode === "run" ? "Run" : "Submit"}
</p>

            {executionResult.message && (
              <p className="mb-3 text-sm leading-6 text-red-300">
                {executionResult.message}
              </p>
            )}

            {executionResult.totalTestCases !== undefined && (
              <div className="mb-4 flex flex-wrap gap-6 text-sm">
                <p className="text-slate-300">
                  Passed:{" "}
                  <span className="font-semibold text-green-400">
                    {executionResult.passedTestCases}
                  </span>
                </p>

                <p className="text-slate-300">
                  Total:{" "}
                  <span className="font-semibold text-white">
                    {executionResult.totalTestCases}
                  </span>
                </p>
              </div>
            )}

            {executionResult.executionTime != null && (
              <p className="mb-2 text-sm text-slate-400">
                Execution time: {executionResult.executionTime}
              </p>
            )}

            {executionResult.memory != null && (
              <p className="mb-4 text-sm text-slate-400">
                Memory: {executionResult.memory}
              </p>
            )}

            {executionResult.testCaseResults?.length > 0 && (
              <div className="mt-4 space-y-3">
                <h3 className="font-semibold text-white">
                  Public Test Cases
                </h3>

                {executionResult.testCaseResults.map(
                  (testCase, index) => (
                    <div
                      key={testCase.testCaseId || index}
                      className="rounded-lg border border-slate-800 bg-slate-950 p-4"
                    >
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-sm text-slate-300">
                          Test Case {index + 1}
                        </span>

                        <span
  className={
    testCase.verdict === "ACCEPTED"
      ? "text-sm font-medium text-green-400"
      : "text-sm font-medium text-red-400"
  }
>
  {testCase.verdict === "ACCEPTED"
    ? "Passed"
    : testCase.verdict || testCase.status || "Failed"}
</span>
                      </div>

                      {testCase.input !== undefined && (
                        <>
                          <p className="mb-1 text-xs text-slate-400">
                            Input
                          </p>
                          <pre className="mb-3 overflow-x-auto text-sm text-slate-300">
                            {formatValue(testCase.input)}
                          </pre>
                        </>
                      )}

                      {testCase.expectedOutput !== undefined && (
                        <>
                          <p className="mb-1 text-xs text-slate-400">
                            Expected Output
                          </p>
                          <pre className="mb-3 overflow-x-auto text-sm text-green-300">
                            {formatValue(testCase.expectedOutput)}
                          </pre>
                        </>
                      )}

                      {testCase.actualOutput !== undefined && (
                        <>
                          <p className="mb-1 text-xs text-slate-400">
                            Actual Output
                          </p>
                          <pre className="overflow-x-auto text-sm text-slate-300">
                            {formatValue(testCase.actualOutput)}
                          </pre>
                        </>
                      )}
                    </div>
                  )
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export default ProblemDetail;
