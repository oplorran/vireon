import { EmailsClient } from "@/components/EmailsClient";

export const metadata = { title: "Emails · Admin", robots: { index: false } };

export default function EmailsPage() {
  return <EmailsClient />;
}
