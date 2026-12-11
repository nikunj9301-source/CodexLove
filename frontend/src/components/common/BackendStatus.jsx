import { useEffect, useState } from "react";
import api from "../../services/api.js";

function BackendStatus() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const checkBackend = async () => {
      try {
        const data = await api("/health");
        setHealth(data);
      } catch (err) {
        setError(err.message);
      }
    };

    checkBackend();
  }, []);

  return (
    <div className="rounded-lg bg-slate-900 p-4 text-sm">
      <h2 className="mb-2 font-semibold">Backend Status</h2>

      {health && (
        <div className="text-green-400">
          <p>{health.message}</p>
          <p>Backend: {health.services.backend}</p>
          <p>Database: {health.services.database}</p>
        </div>
      )}

      {error && <p className="text-red-400">{error}</p>}

      {!health && !error && (
        <p className="text-slate-400">Connecting to backend...</p>
      )}
    </div>
  );
}

export default BackendStatus;