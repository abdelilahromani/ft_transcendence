import { Routes, Route } from "react-router-dom";
import Home from "./pages/Home";
import AppLayout from "./layouts/AppLayout";
import Dashboard from "./pages/app/Dashboard";
import Tasks from "./pages/app/Tasks";
import Developer from "./pages/app/Developer";
import TeamOverview from "./pages/app/team/Overview";
import TeamUiRoutes from "./features/team-ui/TeamUiRoutes";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/app" element={<AppLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="tasks" element={<Tasks />} />
        <Route path="developer" element={<Developer />} />

        <Route path="teams/:teamId">
          <Route index element={<TeamOverview />} />
        </Route>
      </Route>
      <Route path="/teams/*" element={<TeamUiRoutes />} />
    </Routes>
  );
}
