"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import styles from "./Nav.module.css";

const LINKS = [
  { href: "/", label: "Find songs" },
  { href: "/duplicates", label: "Duplicates" },
  { href: "/algorithm", label: "Algorithm" },
  { href: "/benchmarks", label: "Benchmarks" },
];

export default function Nav() {
  const pathname = usePathname();
  return (
    <header className={styles.nav}>
      <div className={`wrap ${styles.row}`}>
        <Link href="/" className={styles.brand}>T-Closest</Link>
        <nav aria-label="Pages" className={styles.links}>
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={styles.link}
              aria-current={pathname === link.href ? "page" : undefined}
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
