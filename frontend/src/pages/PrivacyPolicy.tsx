import LegalPage, { type LegalSection } from "../components/LegalPage";

const sections: LegalSection[] = [
  {
    title: "What information TeamRoom uses",
    paragraphs: [
      "TeamRoom uses account and profile information, and the team, task, and message content you add to the app.",
      "If you sign in with 42, TeamRoom receives your 42 account identifier, login, email address and available profile image.",
      "Your browser requests the app font from Google Fonts. Google receives network information needed for that request, including your IP address.",
    ],
  },
  {
    title: "How the information is used",
    paragraphs: [
      "This information supports your account, team collaboration, task tracking, conversations, and app security.",
    ],
  },
  {
    title: "Sign-in cookies and email",
    paragraphs: [
      "A session cookie keeps you signed in for up to seven days. Signing out clears it from your browser. Signing in with 42 also uses a temporary cookie to match your return to the sign-in you started.",
      "TeamRoom uses Brevo to deliver verification and password-reset emails. Brevo receives the destination email address and the message it delivers.",
    ],
  },
  {
    title: "Who can see your content",
    paragraphs: [
      "Team information and team conversations are available to the people with access to that team. Direct conversations are for their participants.",
      "Friend presence is shown to accepted friends when the realtime connection has current presence information.",
    ],
  },
  {
    title: "Your account choices",
    paragraphs: [
      "Account details are stored while the account is active. You can update your profile or request permanent account deletion in Profile. A System Admin can also delete an account.",
      "Deleting an account removes its direct conversations for both participants, including messages written by the other person. Team chats remain, but messages written by the deleted account are removed. Team tasks remain and assignments to the deleted account are cleared.",
      "Contact the TeamRoom project maintainers about questions concerning your information.",
    ],
  },
];

export default function PrivacyPolicy() {
  return (
    <LegalPage
      title="Privacy Policy"
      introduction="This page explains what information TeamRoom uses and how it appears in the app."
      sections={sections}
      relatedPage={{
        label: "Terms of Service",
        to: "/terms",
      }}
    />
  );
}