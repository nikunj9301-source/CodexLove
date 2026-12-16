
const executionConfig = Object.freeze({
  dockerExecutable: "docker",

  image: process.env.EXECUTION_IMAGE || "node:20-alpine",

  memoryLimit: "256m",
  memorySwapLimit: "256m",

  cpuLimit: 1,
  pidsLimit: 64,

  timeoutMs: 2000,

  maxOutputBytes: 64 * 1024,

  tmpfsSize: "16m",
});

export default executionConfig;
