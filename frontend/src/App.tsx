import type { ReactNode } from "react";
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

function page(title: string, content: ReactNode) {
  return <><title>{`${title} | TeamRoom`}</title>{content}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={page("Welcome", <Home />)} />
      <Route path="/login" element={page("Sign in", <Login />)} />
      <Route path="/register" element={page("Register", <Register />)} />
      <Route path="/check-email" element={page("Check email", <CheckEmail />)} />
      <Route path="/verify-email" element={page("Verify email", <VerifyEmail />)} />
      <Route path="/forgot-password" element={page("Forgot password", <ForgotPassword />)} />
      <Route path="/reset-password" element={page("Reset password", <ResetPassword />)} />
      <Route path="/privacy" element={page("Privacy policy", <PrivacyPolicy />)} />
      <Route path="/terms" element={page("Terms of service", <TermsOfService />)} />

      <Route element={<ProtectedRoute />}>
        <Route path="/app" element={<AppLayout />}>
          <Route index element={page("Home", <Dashboard />)} />
          <Route path="tasks" element={page("My tasks", <MyTasks />)} />
          <Route path="profile" element={page("Profile", <Profile />)} />
          <Route path="profile/admin-access" element={page("Admin access reviews", <AdminAccessReviews />)} />
          <Route path="people" element={page("People", <People />)} />
          <Route path="people/:userId" element={page("Person profile", <PersonProfile />)} />
          <Route path="invitations" element={page("Invitations", <Invitations />)} />
          <Route path="notifications" element={page("Notifications", <Notifications />)} />
          <Route path="team-history" element={page("Team history", <TeamHistory />)} />
          <Route path="developer" element={page("Developer", <Developer />)} />

          <Route element={<AdminRoute />}>
            <Route path="admin" element={page("Administration", <AdminConsole />)} />
          </Route>

          <Route path="messages">
            <Route index element={page("Messages", <Messages />)} />
            <Route path=":conversationId" element={page("Conversation", <Messages />)} />
          </Route>

          <Route path="teams">
            <Route index element={page("Teams", <Teams />)} />
            <Route path=":teamId">
              <Route index element={page("Team overview", <TeamOverview />)} />
              <Route path="chat" element={page("Team chat", <Messages />)} />
              <Route path="members" element={page("Team members", <TeamMembers />)} />
              <Route path="tasks" element={page("Team tasks", <TeamTasks />)} />
            </Route>
          </Route>
        </Route>
      </Route>
      <Route path="*" element={page("Page not found", <NotFound />)} />
    </Routes>
  );
}
