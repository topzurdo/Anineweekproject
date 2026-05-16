import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Pricing } from "@/components/landing/pricing";
import { FAQ } from "@/components/landing/faq";
import { CTA } from "@/components/landing/cta";

export const metadata = {
  title: "Цены",
  description: "Тарифы BotForge: бесплатно, Старт 499₽, Pro 1490₽, Бизнес 4990₽. Без скрытых платежей.",
};

export default function PricingPage() {
  return (
    <>
      <SiteHeader />
      <main className="pt-8">
        <Pricing />
        <FAQ />
        <CTA />
      </main>
      <SiteFooter />
    </>
  );
}
