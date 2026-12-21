
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import executionConfig from "../../config/execution.config.js";

const MAX_SOURCE_CODE_BYTES = 50_000;
const HOST_TIMEOUT_MARGIN_MS = 15_000;

const WATCHDOG_SCRIPT = `
cat > /tmp/submission.js || exit 125

node /tmp/submission.js &
PID=$!

(
  sleep "$1"
  touch /tmp/codexlove-timeout
  kill -KILL "$PID" 2>/dev/null
) &
WATCHDOG=$!

wait "$PID"
STATUS=$?

kill "$WATCHDOG" 2>/dev/null
wait "$WATCHDOG" 2>/dev/null

if [ -f /tmp/codexlove-timeout ]; then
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

function inspectContainer(containerName) {
  return new Promise((resolve, reject) => {
    const inspector = spawn(
      executionConfig.dockerExecutable,
      [
        "inspect",
        "--format",
        "{{json .State}}",
        containerName
      ],
      { stdio: ["ignore", "pipe", "pipe"] }
    );

    const stdout = [];
    const stderr = [];

    inspector.stdout.on("data", (chunk) => stdout.push(chunk));
    inspector.stderr.on("data", (chunk) => stderr.push(chunk));

    inspector.on("error", reject);

    inspector.on("close", (exitCode) => {
      if (exitCode !== 0) {
        reject(
          new Error(
            `Docker inspection failed: ${Buffer.concat(stderr).toString("utf8")}`
          )
        );
        return;
      }

      try {
        resolve(JSON.parse(Buffer.concat(stdout).toString("utf8")));
      } catch (error) {
        reject(error);
      }
    });
  });
}

function removeContainer(containerName) {
  return new Promise((resolve) => {
    const remover = spawn(
      executionConfig.dockerExecutable,
      ["rm", "-f", containerName],
      { stdio: "ignore" }
    );

    remover.on("error", () => resolve());
    remover.on("close", () => resolve());
  });
}

export function executeJavaScript(
  sourceCode,
  { timeLimit, memoryLimit } = {}
) {
  if (typeof sourceCode !== "string" || !sourceCode.trim()) {
    throw new TypeError("Source code must be a non-empty string.");
  }

  if (Buffer.byteLength(sourceCode, "utf8") > MAX_SOURCE_CODE_BYTES) {
    throw new RangeError("Source code exceeds the 50 KB limit.");
  }

  if (
    !Number.isInteger(timeLimit) ||
    timeLimit < 1 ||
    timeLimit > 10
  ) {
    throw new RangeError("Time limit must be between 1 and 10 seconds.");
  }

  if (
    !Number.isInteger(memoryLimit) ||
    memoryLimit < 64 ||
    memoryLimit > 512
  ) {
    throw new RangeError("Memory limit must be between 64 and 512 MB.");
  }

  const containerName = `codexlove-${randomUUID()}`;
  const startedAt = process.hrtime.bigint();

  const hostTimeoutMs =
    timeLimit * 1000 + HOST_TIMEOUT_MARGIN_MS;

  const args = [
    "run",
    "--name", containerName,
    "--interactive",
    "--network=none",
    "--read-only",
    `--memory=${memoryLimit}m`,
    `--memory-swap=${memoryLimit}m`,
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
    String(timeLimit)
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
    }, hostTimeoutMs);

    child.on("error", (error) => {
      if (settled) return;

      settled = true;
      clearTimeout(timeout);
      reject(error);
    });

    child.on("close", async (exitCode) => {
      if (settled) return;

      settled = true;
      clearTimeout(timeout);

      const durationMs = Number(
        process.hrtime.bigint() - startedAt
      ) / 1_000_000;

      try {
        const containerState = await inspectContainer(containerName);

        resolve({
          stdout: Buffer.concat(stdout).toString("utf8"),
          stderr: Buffer.concat(stderr).toString("utf8"),
          exitCode,
          timedOut: timedOut || exitCode === 124,
          memoryLimitExceeded: containerState.OOMKilled === true,
          outputLimitExceeded,
          durationMs
        });
      } catch (error) {
        reject(error);
      } finally {
        await removeContainer(containerName);
      }
    });

    child.stdin.end(sourceCode);
  });
}
