import LegalPage, { type LegalSection } from "../components/LegalPage";

const sections: LegalSection[] = [
  {
    title: "Using TeamRoom",
    paragraphs: [
      "TeamRoom provides tools for teams to organize tasks and communicate.",
      "Use the app and its shared spaces in a way that respects other people.",
    ],
  },
  {
    title: "Your account",
    paragraphs: [
      "Keep your sign-in credentials and API keys private. Activity performed through your account may affect the teams and conversations you can access.",
    ],
  },
  {
    title: "Content you add",
    paragraphs: [
      "You are responsible for the tasks, messages, and other content you add to TeamRoom.",
      "Only share content with teams or people who should have access to it.",
      "If either participant’s account is deleted, both participants lose the direct conversation and all its messages. In team chats, messages written by the deleted account are removed.",
    ],
  },
  {
    title: "Acceptable use",
    paragraphs: [
      "Do not use TeamRoom to harass people, share unlawful content, or interfere with the service.",
    ],
  },
  {
    title: "API access",
    paragraphs: [
      "API keys grant access to supported endpoints. Keep keys secure and follow the limits shown in the developer area.",
    ],
  },
];

export default function TermsOfService() {
  return (
    <LegalPage
      title="Terms of Service"
      introduction="These terms describe the basic responsibilities involved in using TeamRoom."
      sections={sections}
      relatedPage={{
        label: "Privacy Policy",
        to: "/privacy",
      }}
    />
  );
}