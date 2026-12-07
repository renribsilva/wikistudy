import Link from "next/link";
import styles from "./primary.module.css";
import type { ReactNode, MouseEventHandler } from "react";

type AuthPrimaryLinkProps = {
  href: string;
  children: ReactNode;
  className?: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
};

function PrimaryAuthLink({
  href,
  children,
  className,
  onClick,
}: AuthPrimaryLinkProps) {
  return (
    <Link
      href={href}
      className={`${styles.primary_link} ${className ?? ""}`}
      onClick={onClick}
    >
      {children}
    </Link>
  );
}

export default PrimaryAuthLink;
