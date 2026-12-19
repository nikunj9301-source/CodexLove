
import { randomUUID } from "node:crypto";

const FUNCTION_NAME_PATTERN = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/**
 * Builds trusted execution code around the user's submission.
 * Expected outputs are deliberately excluded.
 */
export function createExecutionHarness({
  sourceCode,
  functionName,
  input,
}) {
  if (typeof sourceCode !== "string" || !sourceCode.trim()) {
    throw new TypeError("Source code must be a non-empty string.");
  }

  if (
    typeof functionName !== "string" ||
    !FUNCTION_NAME_PATTERN.test(functionName)
  ) {
    throw new TypeError("Invalid problem function name.");
  }

  if (!Array.isArray(input)) {
    throw new TypeError("Testcase input must be an array.");
  }

  const resultMarker = `__CODEXLOVE_RESULT_${randomUUID()}__`;

  // Serialize testcase arguments safely for the generated JavaScript.
  const serializedInput = JSON.stringify(JSON.stringify(input));

  const harness = `
(async () => {
  try {
    const __codexloveArgs = JSON.parse(${serializedInput});

    const __codexloveResult = await ${functionName}(
      ...__codexloveArgs
    );

    const __codexloveSerialized = JSON.stringify(
      __codexloveResult
    );

    if (__codexloveSerialized === undefined) {
      throw new TypeError(
        "Function returned a value that cannot be serialized as JSON."
      );
    }

    process.stdout.write(
      ${JSON.stringify(resultMarker)} +
      JSON.stringify({
        ok: true,
        result: JSON.parse(__codexloveSerialized)
      }) +
      "\\n"
    );
  } catch (error) {
    process.stdout.write(
      ${JSON.stringify(resultMarker)} +
      JSON.stringify({
        ok: false,
        error: {
          name: error?.name || "Error",
          message: error?.message || "Execution failed"
        }
      }) +
      "\\n"
    );
  }
})();
`;

  return {
    source: `${sourceCode}\n${harness}`,
    resultMarker,
  };
}

/**
 * Extracts the structured result from Docker stdout.
 * Ordinary console output from submitted code is ignored.
 */
export function parseExecutionResult(stdout, resultMarker) {
  if (typeof stdout !== "string" || typeof resultMarker !== "string") {
    throw new TypeError("Invalid execution output.");
  }

  const resultLine = stdout
    .split("\n")
    .find((line) => line.startsWith(resultMarker));

  if (!resultLine) {
    throw new Error("Execution result could not be found.");
  }

  try {
    return JSON.parse(resultLine.slice(resultMarker.length));
  } catch {
    throw new Error("Execution returned an invalid result.");
  }
}
