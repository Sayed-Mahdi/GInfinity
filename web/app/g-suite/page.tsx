import Link from "next/link";
import {
  ArrowUpRight,
  FileUp,
  FolderOpen,
  HandCoins,
  Layers3,
  Repeat2,
  ScanLine,
  ShieldCheck,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import styles from "./g-suite.module.css";

type SuiteTool = {
  name: string;
  description: string;
  detail: string;
  icon: LucideIcon;
  href?: string;
};

// Only features with working GInfinity routes have links.
// Planned features are informational; this hub does not save expenses.
const TOOLS: SuiteTool[] = [
  {
    name: "Import Statements",
    description: "Bring your transactions together.",
    detail: "Upload, preview and confirm bank statement transactions.",
    icon: FileUp,
    href: "/imports",
  },
  {
    name: "Subscriptions",
    description: "See what renews.",
    detail: "Identify recurring payments already in your transaction history.",
    icon: Repeat2,
    href: "/subscriptions",
  },
  {
    name: "Smart Receipts",
    description: "Every detail, reviewed.",
    detail: "Scan receipts and link them to existing purchases — without double counting.",
    icon: ScanLine,
    href: "/g-suite/receipts",
  },
  {
    name: "Split Bills",
    description: "Share costs with clarity.",
    detail: "Divide shared expenses and track who owes what.",
    icon: UsersRound,
    href: "/g-suite/split",
  },
  {
    name: "Receipt Vault",
    description: "Keep the important details.",
    detail: "Organize, search, and securely view your receipts and financial documents.",
    icon: FolderOpen,
    href: "/g-suite/vault",
  },
  {
    name: "Reimbursements",
    description: "Stay on top of repayments.",
    detail: "Track claims, partial payments and who owes what — without double counting.",
    icon: HandCoins,
    href: "/g-suite/reimbursements",
  },
];

function FeatureCard({ tool }: { tool: SuiteTool }) {
  const Icon = tool.icon;
  const available = Boolean(tool.href);
  const contents = (
    <>
      <div className={styles.cardTop}>
        <div className={styles.iconWrap} aria-hidden="true"><Icon size={24} strokeWidth={1.55} /></div>
        <span className={`${styles.availability} ${available ? styles.available : styles.planned}`}>
          <span className={styles.statusDot} aria-hidden="true" />
          {available ? "Available" : "Coming soon"}
        </span>
      </div>
      <div className={styles.cardBody}>
        <h2>{tool.name}</h2>
        <p className={styles.cardDescription}>{tool.description}</p>
        <p className={styles.cardDetail}>{tool.detail}</p>
      </div>
      <div className={styles.cardBottom}>
        <span>{available ? "Open tool" : "In development"}</span>
        {available && <ArrowUpRight size={17} aria-hidden="true" />}
      </div>
    </>
  );

  if (tool.href) {
    return <Link href={tool.href} className={`${styles.card} ${styles.cardReady}`} aria-label={`Open ${tool.name}`}>
      {contents}
    </Link>;
  }
  return <article className={`${styles.card} ${styles.cardFuture}`} aria-label={`${tool.name} — coming soon`}>
    {contents}
  </article>;
}

export default function GSuitePage() {
  const available = TOOLS.filter(tool => tool.href).length;
  return <div className={styles.suite}>
    <header className={styles.hero}>
      <div className={styles.heroCopy}>
        <div className={styles.overline}><Layers3 size={15} strokeWidth={1.6} aria-hidden="true" /> GINFINITY / YOUR WORKSPACE</div>
        <h1>G Suite<span className={styles.headingPeriod}>.</span></h1>
        <p className={styles.heroDescription}>Your essential financial tools, thoughtfully brought together.</p>
        <div className={styles.heroMeta}>
          <span><span className={styles.metaDot} />{available} tools available</span>
          <span className={styles.metaDivider} aria-hidden="true" />
          <span>{TOOLS.length - available} on the horizon</span>
        </div>
      </div>
      <div className={styles.heroArt} aria-hidden="true"><div className={styles.glow} /><span>∞</span></div>
    </header>

    <section className={styles.toolsSection} aria-labelledby="suite-section-heading">
      <div className={styles.sectionHeading}>
        <div>
          <span className={styles.sectionEyebrow}>EXPLORE THE SUITE</span>
          <h2 id="suite-section-heading">Made for your money.</h2>
        </div>
        <span className={styles.toolCount}>0{TOOLS.length} / FEATURES</span>
      </div>
      <div className={styles.cards}>
        {TOOLS.map(tool => <FeatureCard key={tool.name} tool={tool} />)}
      </div>
    </section>

    <div className={styles.integrityNote}>
      <ShieldCheck size={18} strokeWidth={1.6} aria-hidden="true" />
      <p><strong>One connected financial picture.</strong> Subscription insights use existing transactions, so viewing them here never doubles your expenses. Upcoming tools will follow the same principle.</p>
    </div>
  </div>;
}
