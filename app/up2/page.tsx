import { UpsellShell } from "@/components/UpsellShell";
import { CHECKOUT, PRICES, ROUTES } from "@/lib/config";

export const metadata = {
  title: "Performance Manual · Vireon Protocol",
  robots: { index: false, follow: false },
};

export default function Up2Page() {
  return (
    <UpsellShell
      step={2}
      notice="⭐ MEMBERS ONLY · Reserved for new protocol users"
      noticeTone="blue"
      module="Performance Module"
      status="Status: Manual Ready for Download"
      title="Go Beyond Firmness — Master Your Performance"
      intro="Firmness is the foundation. This manual adds the techniques that make the difference: timing, rhythm, and positions backed by real feedback from thousands of couples."
      preview={{
        label: "What's Inside",
        items: ["📐|Optimal Angles", "🎯|Rhythm Techniques", "⏳|Duration Control"],
      }}
      pillar={[
        { icon: "📐", title: "Best Angles" },
        { icon: "🎯", title: "Timing" },
        { icon: "⏳", title: "+40 min" },
      ]}
      selection={{ title: "📘|Yes, Add the Performance Manual", detail: "Practical techniques · Instant access" }}
      price={PRICES.up2.charged}
      buyHref={CHECKOUT.up2}
      buyText="YES, ADD THE MANUAL →"
      guarantee="⏳ This offer won't appear again"
      declineTo={ROUTES.up3}
      declineText="No, thanks — I'll skip this one"
    />
  );
}
