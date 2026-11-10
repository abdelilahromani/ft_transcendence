import { Routes, Route } from "react-router-dom";
import Home from "./pages/Home";
import ApiDocs from "./pages/ApiDocs";
import AppLayout from "./layouts/AppLayout";
import Dashboard from "./pages/Dashboard";
import MyTasks from "./pages/tasks/MyTasks";
import TeamUiRoutes from "./features/team-ui/TeamUiRoutes";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/docs/api" element={<ApiDocs />} />
      <Route path="/app" element={<AppLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="tasks" element={<MyTasks />} />
      </Route>
      <Route path="/teams/*" element={<TeamUiRoutes />} />
    </Routes>
  );
}
