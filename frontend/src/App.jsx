import './App.css'
import { useEffect, useState } from "react";
import api from "./services/api.js";

function App() {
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
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
      <div className="bg-slate-900 p-8 rounded-xl">
        <h1 className="text-2xl font-bold mb-4">
          CodexLove API Integration
        </h1>

        {health && (
          <div className="text-green-400">
            <p>{health.message}</p>
            <p>Backend: {health.services.backend}</p>
            <p>Database: {health.services.database}</p>
          </div>
        )}

        {error && <p className="text-red-400">{error}</p>}

        {!health && !error && <p>Connecting to backend...</p>}
      </div>
    </div>
  );
}

export default App;