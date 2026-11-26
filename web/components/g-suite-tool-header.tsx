import type { ReactNode } from "react";
import styles from "./g-suite-tool-header.module.css";

/** Shared header for the six G Suite tools. The back link is supplied by AppShell. */
export function GSuiteToolHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <header className={styles.header}>
      <div className={styles.identity}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.description}>{description}</p>
      </div>
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </header>
  );
}

/** Makes every tool use the same content width and top alignment. */
export const suitePageClassName = styles.pageContainer;
