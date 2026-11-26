import { BrevoClient } from "@getbrevo/brevo";

export async function sendEmail(
  to: string,
  subject: string,
  htmlContent: string
): Promise<void> {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL;
  const senderName = process.env.BREVO_SENDER_NAME;

  if (!apiKey || !senderEmail || !senderName) {
    throw new Error("Brevo email configuration is missing");
  }

  const brevo = new BrevoClient({
    apiKey,
  });

  await brevo.transactionalEmails.sendTransacEmail({
    sender: {
      name: senderName,
      email: senderEmail,
    },
    to: [{ email: to }],
    subject,
    htmlContent,
  });
}