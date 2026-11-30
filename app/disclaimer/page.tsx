import { LegalShell } from "@/components/LegalShell";

export const metadata = { title: "Disclaimer · Vireon Protocol" };

export default function DisclaimerPage() {
  return (
    <LegalShell title="Health Disclaimer">
      <p>Last updated: November 2026</p>

      <h2>Not medical advice</h2>
      <p>Vireon Protocol is an educational wellness program. The information provided is for general educational purposes only and should not be considered professional medical advice, diagnosis, or treatment.</p>

      <h2>No guarantees</h2>
      <p>Individual results vary significantly. We do not guarantee any specific outcome. The testimonials and examples used are illustrative and reflect individual experiences — they should not be interpreted as typical or guaranteed results.</p>

      <h2>Consult your doctor</h2>
      <p>Before starting any new health protocol, supplement regimen, or dietary change, consult with a qualified healthcare professional. This is especially important if you have pre-existing medical conditions, take prescription medications, or have concerns about your health.</p>

      <h2>Ingredients</h2>
      <p>The protocol references common household ingredients. While generally recognized as safe for consumption, individual reactions may vary. If you experience any adverse effects, discontinue use and consult a healthcare provider immediately.</p>

      <h2>No doctor-patient relationship</h2>
      <p>Use of this program does not establish a doctor-patient relationship. The educational content is not a substitute for in-person consultation with a licensed medical professional.</p>
    </LegalShell>
  );
}
