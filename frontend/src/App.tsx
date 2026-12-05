import { Routes, Route } from "react-router-dom";
import Home from "./pages/Home";
import AppLayout from "./layouts/AppLayout";
import Dashboard from "./pages/app/Dashboard";
import MyTasks from "./pages/app/MyTasks";
import Developer from "./pages/app/Developer";
import Teams from "./pages/app/Teams";
import TeamOverview from "./pages/app/team/Overview";
import TeamMembers from "./pages/app/team/Members";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ProtectedRoute from "./components/ProtectedRoute";
import Profile from "./pages/app/Profile";
import People from "./pages/app/People";
import PersonProfile from "./pages/app/PersonProfile";
import Messages from "./pages/app/Messages";
import CheckEmail from "./pages/CheckEmail";
import VerifyEmail from "./pages/VerifyEmail";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Invitations from "./pages/app/Invitations";
import TeamTasks from "./pages/app/team/TeamTasks";
import TeamHistory from "./pages/app/TeamHistory";
import AdminConsole from "./pages/app/AdminConsole";
import AdminRoute from "./components/AdminRoute";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import TermsOfService from "./pages/TermsOfService";
import NotFound from "./pages/NotFound";
import Notifications from "./pages/app/Notifications";
import AdminAccessReviews from "./pages/app/AdminAccessReviews";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/check-email" element={<CheckEmail />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/privacy" element={<PrivacyPolicy />} />
      <Route path="/terms" element={<TermsOfService />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/app" element={<AppLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="tasks" element={<MyTasks />} />
          <Route path="profile" element={<Profile />} />
          <Route path="profile/admin-access" element={<AdminAccessReviews />} />
          <Route path="people" element={<People />} />
          <Route path="people/:userId" element={<PersonProfile />} />
          <Route path="invitations" element={<Invitations />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="team-history" element={<TeamHistory />} />
          <Route path="developer" element={<Developer />} />

          <Route element={<AdminRoute />}>
            <Route path="admin" element={<AdminConsole />} />
          </Route>

          <Route path="messages">
            <Route index element={<Messages />} />
            <Route path=":conversationId" element={<Messages />} />
          </Route>

          <Route path="teams">
            <Route index element={<Teams />} />
            <Route path=":teamId">
              <Route index element={<TeamOverview />} />
              <Route path="chat" element={<Messages />} />
              <Route path="members" element={<TeamMembers />} />
              <Route path="tasks" element={<TeamTasks />} />
            </Route>
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
