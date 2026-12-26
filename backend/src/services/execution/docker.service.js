import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import executionConfig from "../../config/execution.config.js";

const MAX_SOURCE_CODE_BYTES = 50_000;
const HOST_TIMEOUT_MARGIN_MS = 15_000;

function extractMemoryUsage(stderr, memoryMarker) {
  const marker = `__CODEXLOVE_MEMORY_${memoryMarker}=`;
  const lines = stderr.split("\n");

  let memoryUsageMb = null;

  const filteredLines = lines.filter((line) => {
    if (!line.startsWith(marker)) {
      return true;
    }

    const memoryBytes = Number(line.slice(marker.length));

    if (Number.isFinite(memoryBytes) && memoryBytes > 0) {
      memoryUsageMb = Number(
        (memoryBytes / (1024 * 1024)).toFixed(2)
      );
    }

    return false;
  });

  return {
    memoryUsageMb,
    stderr: filteredLines.join("\n").trim(),
  };
}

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
  STATUS=124
fi

MEMORY_BYTES=$(cat /sys/fs/cgroup/memory.peak 2>/dev/null || cat /sys/fs/cgroup/memory/memory.max_usage_in_bytes 2>/dev/null || true)
printf '\\n__CODEXLOVE_MEMORY_%s=%s\\n' "$2" "$MEMORY_BYTES" >&2

exit "$STATUS"
`;

function stopContainer(containerName) {
  return new Promise((resolve) => {
    const killer = spawn(
      executionConfig.dockerExecutable,
      ["kill", containerName],
      { stdio: "ignore" }
    );

    killer.on("error", () => resolve());
    killer.on("close", () => resolve());
  });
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

function runDockerCommand(args) {
  return new Promise((resolve, reject) => {
    const command = spawn(
      executionConfig.dockerExecutable,
      args,
      { stdio: ["ignore", "pipe", "pipe"] }
    );

    const stdout = [];
    const stderr = [];

    command.stdout.on("data", (chunk) => stdout.push(chunk));
    command.stderr.on("data", (chunk) => stderr.push(chunk));

    command.on("error", reject);

    command.on("close", (exitCode) => {
      if (exitCode !== 0) {
        reject(
          new Error(
            `Docker command failed: ${Buffer.concat(stderr).toString("utf8")}`
          )
        );
        return;
      }

      resolve(Buffer.concat(stdout).toString("utf8").trim());
    });
  });
}

// Discover only containers explicitly managed by CodexLove.
export async function listManagedExecutionContainers() {
  const output = await runDockerCommand([
    "ps",
    "-aq",
    "--filter",
    "label=codexlove.managed=execution",
  ]);

  const containerIds = output
    ? output.split("\n").filter(Boolean)
    : [];

  const containers = [];

  for (const containerId of containerIds) {
    const labelsOutput = await runDockerCommand([
      "inspect",
      "--format",
      '{{json .Config.Labels}}',
      containerId,
    ]);

    const labels = JSON.parse(labelsOutput || "{}");

    if (
      labels["codexlove.managed"] !== "execution" ||
      !labels["codexlove.submissionId"] ||
      !labels["codexlove.leaseToken"]
    ) {
      continue;
    }

    containers.push({
      containerId,
      submissionId: labels["codexlove.submissionId"],
      leaseToken: labels["codexlove.leaseToken"],
    });
  }

  return containers;
}

// This cleanup-specific remover reports failures instead of silently
// treating an unsuccessful removal as success.
export async function removeManagedExecutionContainer(containerId) {
  await runDockerCommand(["rm", "-f", containerId]);
}

export function executeJavaScript(
  sourceCode,
  { submissionId ,leaseToken,timeLimit, memoryLimit, signal } = {}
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

  if (signal?.aborted) {
    return Promise.reject(
      signal.reason || new Error("Execution was cancelled.")
    );
  }

  const containerName = `codexlove-${randomUUID()}`;
  const memoryMarker = randomUUID();
  const startedAt = process.hrtime.bigint();

  const hostTimeoutMs =
    timeLimit * 1000 + HOST_TIMEOUT_MARGIN_MS;

  const args = [
    "run",
    "--name", containerName,
    "--label", "codexlove.managed=execution",
    "--label", `codexlove.submissionId=${submissionId}`,
    "--label", `codexlove.leaseToken=${leaseToken}`,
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
    String(timeLimit),
    memoryMarker
  ];

  return new Promise((resolve, reject) => {
    const stdout = [];
    const stderr = [];

    let outputBytes = 0;
    let timedOut = false;
    let outputLimitExceeded = false;
    let cancelled = false;
    let settled = false;
    let cleanupPromise = null;

    const child = spawn(executionConfig.dockerExecutable, args, {
      stdio: ["pipe", "pipe", "pipe"]
    });

    const cleanup = () => {
      if (!cleanupPromise) {
        cleanupPromise = removeContainer(containerName);
      }

      return cleanupPromise;
    };

    const cancelExecution = () => {
      if (cancelled || settled) return;

      cancelled = true;

      // Attempt to stop an already-created container.
      void stopContainer(containerName);

      // Stop the Docker CLI process.
      // Final cleanup will remove the container after the process closes.
      child.kill("SIGTERM");
    };

    const onAbort = () => {
      cancelExecution();
    };

    signal?.addEventListener("abort", onAbort, { once: true });

    const collectOutput = (chunk, destination) => {
      if (outputLimitExceeded || cancelled) return;

      const remaining = executionConfig.maxOutputBytes - outputBytes;
      const acceptedChunk = chunk.subarray(0, Math.max(0, remaining));

      if (acceptedChunk.length > 0) {
        destination.push(acceptedChunk);
        outputBytes += acceptedChunk.length;
      }

      if (chunk.length > remaining) {
        outputLimitExceeded = true;
        void stopContainer(containerName);
        child.kill("SIGTERM");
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
      void stopContainer(containerName);
      child.kill("SIGTERM");
    }, hostTimeoutMs);

    child.on("error", async (error) => {
      if (settled) return;

      settled = true;
      clearTimeout(timeout);
      signal?.removeEventListener("abort", onAbort);

      await cleanup();

      reject(
        cancelled
          ? signal?.reason || new Error("Execution was cancelled.")
          : error
      );
    });

    child.on("close", async (exitCode) => {
      if (settled) return;

      settled = true;
      clearTimeout(timeout);
      signal?.removeEventListener("abort", onAbort);

      try {
        if (cancelled || signal?.aborted) {
          throw (
            signal?.reason ||
            new Error("Execution was cancelled.")
          );
        }

        const containerState = await inspectContainer(containerName);
        const rawStdout = Buffer.concat(stdout).toString("utf8");
        const rawStderr = Buffer.concat(stderr).toString("utf8");
        const memoryResult = extractMemoryUsage(rawStderr, memoryMarker);

        resolve({
          stdout: rawStdout,
          stderr: memoryResult.stderr,
          memoryUsageMb: memoryResult.memoryUsageMb,
          exitCode,
          timedOut: timedOut || exitCode === 124,
          memoryLimitExceeded: containerState.OOMKilled === true,
          outputLimitExceeded,
          durationMs: Number(
            process.hrtime.bigint() - startedAt
          ) / 1_000_000
        });
      } catch (error) {
        reject(error);
      } finally {
        await cleanup();
      }
    });

    if (signal?.aborted) {
      cancelExecution();
      return;
    }

    child.stdin.end(sourceCode);
  });
}