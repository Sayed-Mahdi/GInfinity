import Link from "next/link";
import {
  ArrowUpRight,
  FileUp,
  FolderOpen,
  HandCoins,
  Repeat2,
  ScanLine,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import styles from "./g-suite.module.css";

type SuiteTool = {
  name: string;
  href: string;
  icon: LucideIcon;
};

// Keep these six tools and their existing routes unchanged.
// The suite is a navigation hub: opening a card never creates a financial record.
const TOOLS: SuiteTool[] = [
  { name: "Import Statements", href: "/imports", icon: FileUp },
  { name: "Subscriptions", href: "/subscriptions", icon: Repeat2 },
  { name: "Smart Receipts", href: "/g-suite/receipts", icon: ScanLine },
  { name: "Split Bills", href: "/g-suite/split", icon: UsersRound },
  { name: "Receipt Vault", href: "/g-suite/vault", icon: FolderOpen },
  { name: "Reimbursements", href: "/g-suite/reimbursements", icon: HandCoins },
];

function FeatureCard({ tool }: { tool: SuiteTool }) {
  const Icon = tool.icon;
  return (
    <Link href={tool.href} className={styles.card} aria-label={`Open ${tool.name}`}>
      <div className={styles.iconWrap} aria-hidden="true">
        <Icon size={25} strokeWidth={1.65} />
      </div>
      <h2 className={styles.cardTitle}>{tool.name}</h2>
      <div className={styles.cardFooter} aria-hidden="true">
        <ArrowUpRight size={21} strokeWidth={1.55} />
      </div>
    </Link>
  );
}

export default function GSuitePage() {
  return (
    <div className={styles.suite}>
      <header className={styles.header}>
        <h1>G Suite</h1>
        <span className={styles.watermark} aria-hidden="true">∞</span>
      </header>
      <nav className={styles.cards} aria-label="G Suite tools">
        {TOOLS.map(tool => <FeatureCard key={tool.href} tool={tool} />)}
      </nav>
    </div>
  );
}
