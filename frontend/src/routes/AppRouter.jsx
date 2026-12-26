
import { Routes, Route } from "react-router-dom";

import MainLayout from "../components/layout/MainLayout.jsx";
import ProtectedRoute from "../components/auth/ProtectedRoute.jsx";
import GuestRoute from "../components/auth/GuestRoute.jsx";

import Home from "../pages/Home.jsx";
import Login from "../pages/Login.jsx";
import Register from "../pages/Register.jsx";
import Problems from "../pages/Problems.jsx";
import ProblemDetail from "../pages/ProblemDetail.jsx";
import Dashboard from "../pages/Dashboard.jsx";
import SubmissionHistory from "../pages/SubmissionHistory.jsx";
import ProblemDiscussions from "../pages/ProblemDiscussions.jsx";
import Bookmarks from "../pages/Bookmarks.jsx";

function AppRouter() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        {/* Public routes */}
        <Route path="/" element={<Home />} />
        <Route path="/problems" element={<Problems />} />
        <Route path="/problems/:slug" element={<ProblemDetail />} />

        <Route
          path="/problems/:slug/discussions"
          element={<ProblemDiscussions />}
        />

        <Route
          path="/discussions/:discussionId"
          element={<ProblemDiscussions />}
        />

        {/* Guest-only routes */}
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>

        {/* Authenticated user routes */}
        <Route element={<ProtectedRoute />}>
          <Route path="/bookmarks" element={<Bookmarks />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/submissions" element={<SubmissionHistory />} />
        </Route>
      </Route>
    </Routes>
  );
}

export default AppRouter;
