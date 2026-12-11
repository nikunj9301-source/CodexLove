import BackendStatus from "../components/common/BackendStatus.jsx";

function Home() {
  return (
    <main className="min-h-screen bg-slate-950 p-8 text-white">
      <h1 className="mb-6 text-3xl font-bold">
        Welcome to CodexLove
      </h1>

      <BackendStatus />
    </main>
  );
}

export default Home;