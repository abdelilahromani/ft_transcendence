import LegalPage, { type LegalSection } from "../components/LegalPage";

const sections: LegalSection[] = [
  {
    title: "What information TeamRoom uses",
    paragraphs: [
      "TeamRoom uses account and profile information, and the team, task, and message content you add to the app.",
      "When you use an external sign-in method, TeamRoom receives the account information needed to identify your account.",
    ],
  },
  {
    title: "How the information is used",
    paragraphs: [
      "This information supports your account, team collaboration, task tracking, conversations, and app security.",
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
      "You can update the profile details available in your account settings.",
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