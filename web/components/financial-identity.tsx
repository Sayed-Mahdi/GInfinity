"use client";

/** Distinctive, semantically meaningful identity badges for financial records.
 * Bank/merchant assets are shown only for an explicitly recognized brand.
 * Category icons describe a category, not a supposed corporate logo.
 */
import {
  Baby, Banknote, BookOpen, BriefcaseBusiness, Building2, CarFront, ChartNoAxesCombined,
  Coffee, CreditCard, Dumbbell, Film, Fuel, Gamepad2, Gift, GraduationCap,
  HeartPulse, House, Landmark, Laptop, Lightbulb, Music2, Package, PawPrint,
  PiggyBank, Pill, Plane, ReceiptText, Repeat2, Scissors, ShieldCheck,
  Shirt, ShoppingBag, ShoppingBasket, ShoppingCart, Smartphone,
  Sprout, Tag, Ticket, TrainFront, Tv, UtensilsCrossed, Wallet, Wifi,
  Wrench, Zap, Droplets, CircleParking, type LucideIcon,
} from "lucide-react";
import { BankBrandLogo, MerchantBrandLogo, recognizedMerchant } from "@/components/dashboard-brand-logo";

interface CategoryDefinition { match: RegExp; icon: LucideIcon; tone: string; }
// Specific matches first; matches category name, never invented merchant identities.
const CATEGORY_IDENTITIES: CategoryDefinition[] = [
  { match: /salary|payroll|paycheck|wages|employment|direct.?deposit|bonus/, icon: Banknote, tone: "mint" },
  { match: /freelanc|contract|consult|side.?gig|business.?income/, icon: BriefcaseBusiness, tone: "mint" },
  { match: /interest|dividend|invest|stock|broker|portfolio/, icon: ChartNoAxesCombined, tone: "mint" },
  { match: /refund|reimburse|cashback|rebate/, icon: ReceiptText, tone: "mint" },
  { match: /saving|emergency.?fund|reserve/, icon: PiggyBank, tone: "mint" },
  { match: /grocer|supermarket|produce|vegetable/, icon: ShoppingBasket, tone: "orange" },
  { match: /restaurant|dining|takeout|lunch|breakfast|dinner|food/, icon: UtensilsCrossed, tone: "orange" },
  { match: /coffee|cafe|tea|snack/, icon: Coffee, tone: "orange" },
  { match: /rideshare|uber|lyft|taxi|cab|driving/, icon: CarFront, tone: "cyan" },
  { match: /transport|transit|subway|train|metro|bus|rail|commut/, icon: TrainFront, tone: "cyan" },
  { match: /gas|fuel|petrol|charging|ev.?charg/, icon: Fuel, tone: "cyan" },
  { match: /parking|toll/, icon: CircleParking, tone: "cyan" },
  { match: /flight|airline|airfare|travel/, icon: Plane, tone: "cyan" },
  { match: /rent|mortgage|housing|home.?payment/, icon: House, tone: "violet" },
  { match: /utility|utilities|electric|power|energy/, icon: Zap, tone: "amber" },
  { match: /water|sewer/, icon: Droplets, tone: "cyan" },
  { match: /internet|broadband|wifi/, icon: Wifi, tone: "cyan" },
  { match: /phone|mobile|cellular/, icon: Smartphone, tone: "blue" },
  { match: /health|doctor|medical|hospital|dental|vision|clinic/, icon: HeartPulse, tone: "rose" },
  { match: /pharmac|prescription|medicin/, icon: Pill, tone: "rose" },
  { match: /fitness|gym|exercise|wellness/, icon: Dumbbell, tone: "rose" },
  { match: /education|school|tuition|college|university|course/, icon: GraduationCap, tone: "violet" },
  { match: /book|reading/, icon: BookOpen, tone: "violet" },
  { match: /shopping|retail|purchase|mall/, icon: ShoppingBag, tone: "pink" },
  { match: /clothing|apparel|fashion|shoe/, icon: Shirt, tone: "pink" },
  { match: /beauty|barber|salon|haircut/, icon: Scissors, tone: "pink" },
  { match: /pet|veterinar|animal/, icon: PawPrint, tone: "orange" },
  { match: /baby|childcare|kids/, icon: Baby, tone: "pink" },
  { match: /entertainment|movie|cinema|theater/, icon: Film, tone: "violet" },
  { match: /music|concert|audio/, icon: Music2, tone: "violet" },
  { match: /gaming|video.?game/, icon: Gamepad2, tone: "violet" },
  { match: /streaming|tv|television/, icon: Tv, tone: "violet" },
  { match: /subscription|membership|recurring/, icon: Repeat2, tone: "blue" },
  { match: /software|computer|technology|cloud|app/, icon: Laptop, tone: "blue" },
  { match: /shopping.?online|ecommerce|delivery|shipping/, icon: Package, tone: "pink" },
  { match: /insurance|protection/, icon: ShieldCheck, tone: "blue" },
  { match: /tax|government|irs/, icon: Landmark, tone: "blue" },
  { match: /credit.?card|loan|debt|repayment/, icon: CreditCard, tone: "amber" },
  { match: /transfer|payment/, icon: Wallet, tone: "blue" },
  { match: /home.?improv|repair|maintenance/, icon: Wrench, tone: "amber" },
  { match: /gift|donation|charity/, icon: Gift, tone: "pink" },
  { match: /business|office|work/, icon: Building2, tone: "blue" },
  { match: /garden|plant/, icon: Sprout, tone: "mint" },
  { match: /shopping.?cart|supplies/, icon: ShoppingCart, tone: "orange" },
  { match: /bill|invoice|fee/, icon: ReceiptText, tone: "amber" },
  { match: /income|earning|deposit/, icon: Banknote, tone: "mint" },
  { match: /other|miscellaneous|misc/, icon: Tag, tone: "blue" },
];

export function categoryIconFor(category: string): LucideIcon {
  return CATEGORY_IDENTITIES.find(item => item.match.test(category.toLowerCase()))?.icon ?? Tag;
}

/** Real merchant artwork takes priority. Otherwise a consistent Lucide glyph
 * communicates the actual transaction category, without a made-up brand.
 */
export function FinancialTransactionIcon({ category, description = "" }: {
  category: string; description?: string | null; kind?: "expense" | "income";
}) {
  const known = recognizedMerchant(description || "");
  if (known) return <MerchantBrandLogo merchant={known.label} slug={known.slug} domain={known.domain}/>;
  const categoryName = (category || "Other").trim();
  const Icon = categoryIconFor(categoryName);
  return <span className="financial-identity financial-identity--minimal" role="img"
    aria-label={`${categoryName} category`} title={categoryName}>
    <Icon size={20} strokeWidth={1.75} aria-hidden="true"/>
  </span>;
}

/** Preserve authentic local bank logos for recognized institutions. Never
 * assign a lookalike company logo to unknown banks or account types.
 */
export function AccountIdentityIcon({ name, accountType }: { name: string; accountType?: string }) {
  const normalized = name.toLowerCase();
  const isKnownBank = /\bchase\b|\bjpmorgan\b|\bjpmc\b|bank\s*of\s*america|\bbofa\b|wells\s*fargo|\bciti(?:bank)?\b|capital\s*one|american\s*express|\bamex\b|\bdiscover\b|\bpaypal\b/i.test(normalized);
  if (isKnownBank) return <BankBrandLogo name={name}/>;
  const type = (accountType || "").toLowerCase();
  const Icon = type.includes("cash") ? Wallet : type.includes("credit") ? CreditCard : Landmark;
  return <span className="financial-identity financial-identity--minimal" role="img"
    aria-label={`${name} ${accountType || "account"}`} title={name}>
    <Icon size={20} strokeWidth={1.75} aria-hidden="true"/>
  </span>;
}
