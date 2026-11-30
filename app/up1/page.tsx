import { UpsellShell } from "@/components/UpsellShell";
import { CHECKOUT, PRICES, ROUTES } from "@/lib/config";

export const metadata = {
  title: "7-Day Accelerator · Vireon Protocol",
  robots: { index: false, follow: false },
};

export default function Up1Page() {
  return (
    <UpsellShell
      step={1}
      notice="⚡ EXCLUSIVE · Available for the next 5 minutes only"
      noticeTone="red"
      module="Accelerator Module"
      status="Status: Pending Activation"
      title="See results in 7 days instead of 30"
      intro="The base protocol works in 30 days. The Accelerator compresses the timeline — you follow the same method but with optimized dosing that fast-tracks your body's response."
      pillar={[
        { icon: "⚡", title: "Fast Track" },
        { icon: "📋", title: "Optimized Doses" },
        { icon: "📆", title: "7-Day Plan" },
      ]}
      selection={{ title: "⚡|Yes, Add the 7-Day Accelerator", detail: "Faster results · Full protocol optimization" }}
      price={PRICES.up1.charged}
      buyHref={CHECKOUT.up1}
      buyText="YES, ACCELERATE MY RESULTS →"
      guarantee="✅ 30-Day Money-Back Guarantee"
      declineTo={ROUTES.up2}
      declineText="No, thanks — I'll follow the standard timeline"
    />
  );
}
