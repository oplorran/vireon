import { LegalShell } from "@/components/LegalShell";

export const metadata = { title: "Privacy Policy · Vireon Protocol" };

export default function PrivacyPage() {
  return (
    <LegalShell title="Privacy Policy">
      <p>Last updated: November 2026</p>

      <h2>What we collect</h2>
      <p>When you use our assessment or make a purchase, we may collect: your name, email address, quiz responses, payment information (processed by our payment provider — we never see your full card number), IP address, and browser information.</p>

      <h2>How we use it</h2>
      <ul>
        <li>To deliver your personalized protocol and member area access</li>
        <li>To send transactional emails (purchase confirmation, access link)</li>
        <li>To send recovery reminders if you don't complete your order (you can unsubscribe anytime)</li>
        <li>To improve the product experience</li>
      </ul>

      <h2>Third parties</h2>
      <p>We use Resend for email delivery, CenterPag/PerfectPay for payment processing, and Meta Pixel for advertising measurement. These services receive only the data necessary to perform their function.</p>

      <h2>Cookies</h2>
      <p>We use essential cookies (session, preferences) and analytics cookies (Meta Pixel). You can disable non-essential cookies in your browser settings.</p>

      <h2>Your rights</h2>
      <p>You can request access to, correction of, or deletion of your personal data at any time by emailing us. We respond within 7 business days.</p>

      <h2>Data retention</h2>
      <p>We retain your data for as long as your account is active or as needed to provide services. Assessment data from non-purchasers is deleted after 90 days.</p>

      <h2>Contact</h2>
      <p>For any privacy-related questions, email support@vireonmax.com.</p>
    </LegalShell>
  );
}
