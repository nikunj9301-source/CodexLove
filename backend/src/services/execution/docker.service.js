
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import executionConfig from "../../config/execution.config.js";

const MAX_SOURCE_CODE_BYTES = 50_000;
const HOST_TIMEOUT_MS = executionConfig.timeoutMs + 15_000;

const WATCHDOG_SCRIPT = `
cat > /tmp/submission.js || exit 125

node /tmp/submission.js &
PID=$!

(
  sleep "$1"
  kill -KILL "$PID" 2>/dev/null
) &
WATCHDOG=$!

wait "$PID"
STATUS=$?

kill "$WATCHDOG" 2>/dev/null
wait "$WATCHDOG" 2>/dev/null

if [ "$STATUS" -eq 137 ]; then
  exit 124
fi

exit "$STATUS"
`;

function stopContainer(containerName) {
  const killer = spawn(
    executionConfig.dockerExecutable,
    ["kill", containerName],
    { stdio: "ignore" }
  );

  killer.on("error", () => {});
}

export function executeJavaScript(sourceCode) {
  if (typeof sourceCode !== "string" || !sourceCode.trim()) {
    throw new TypeError("Source code must be a non-empty string.");
  }

  if (Buffer.byteLength(sourceCode, "utf8") > MAX_SOURCE_CODE_BYTES) {
    throw new RangeError("Source code exceeds the 50 KB limit.");
  }

  const containerName = `codexlove-${randomUUID()}`;
  const startedAt = process.hrtime.bigint();

  const args = [
    "run",
    "--rm",
    "--name", containerName,
    "--interactive",
    "--network=none",
    "--read-only",
    `--memory=${executionConfig.memoryLimit}`,
    `--memory-swap=${executionConfig.memorySwapLimit}`,
    `--cpus=${executionConfig.cpuLimit}`,
    `--pids-limit=${executionConfig.pidsLimit}`,
    "--cap-drop=ALL",
    "--security-opt=no-new-privileges",
    "--user=1000:1000",
    `--tmpfs=/tmp:rw,noexec,nosuid,size=${executionConfig.tmpfsSize}`,
    executionConfig.image,
    "sh",
    "-c",
    WATCHDOG_SCRIPT,
    "codexlove-runner",
    String(executionConfig.timeoutMs / 1000)
  ];

  return new Promise((resolve, reject) => {
    const stdout = [];
    const stderr = [];

    let outputBytes = 0;
    let timedOut = false;
    let outputLimitExceeded = false;
    let settled = false;

    const child = spawn(executionConfig.dockerExecutable, args, {
      stdio: ["pipe", "pipe", "pipe"]
    });

    const terminate = () => stopContainer(containerName);

    const collectOutput = (chunk, destination) => {
      if (outputLimitExceeded) return;

      const remaining = executionConfig.maxOutputBytes - outputBytes;
      const acceptedChunk = chunk.subarray(0, Math.max(0, remaining));

      if (acceptedChunk.length > 0) {
        destination.push(acceptedChunk);
        outputBytes += acceptedChunk.length;
      }

      if (chunk.length > remaining) {
        outputLimitExceeded = true;
        terminate();
      }
    };

    child.stdout.on("data", (chunk) => {
      collectOutput(chunk, stdout);
    });

    child.stderr.on("data", (chunk) => {
      collectOutput(chunk, stderr);
    });

    child.stdin.on("error", () => {});

    const timeout = setTimeout(() => {
      timedOut = true;
      terminate();
    }, HOST_TIMEOUT_MS);

    child.on("error", (error) => {
      if (settled) return;

      settled = true;
      clearTimeout(timeout);
      reject(error);
    });

    child.on("close", (exitCode) => {
      if (settled) return;

      settled = true;
      clearTimeout(timeout);

      const durationMs = Number(
        process.hrtime.bigint() - startedAt
      ) / 1_000_000;

      resolve({
        stdout: Buffer.concat(stdout).toString("utf8"),
        stderr: Buffer.concat(stderr).toString("utf8"),
        exitCode,
        timedOut: timedOut || exitCode === 124,
        outputLimitExceeded,
        durationMs
      });
    });

    child.stdin.end(sourceCode);
  });
}
