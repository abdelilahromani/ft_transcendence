import { Route, Routes } from "react-router-dom";
import TeamUiMembersPage from "./TeamUiMembersPage";
import TeamUiNotFoundPage from "./TeamUiNotFoundPage";
import TeamUiOverviewPage from "./TeamUiOverviewPage";
import TeamUiTeamNavigation from "./TeamUiTeamNavigation";
import TeamUiTeamsPage from "./TeamUiTeamsPage";

export default function TeamUiRoutes() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-950 lg:flex">
      <TeamUiTeamNavigation />

      <main className="min-w-0 flex-1 px-6 py-10 sm:px-10 lg:px-12">
        <Routes>
          <Route index element={<TeamUiTeamsPage />} />
          <Route path=":teamId" element={<TeamUiOverviewPage />} />
          <Route path=":teamId/members" element={<TeamUiMembersPage />} />
          <Route path="*" element={<TeamUiNotFoundPage />} />
        </Routes>
      </main>
    </div>
  );
}
