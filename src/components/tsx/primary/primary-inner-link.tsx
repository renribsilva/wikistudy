"use client";

import type { ComponentProps } from "react";
import Link from "next/link";
import styles from "./primary.module.css";

export type PrimaryInnerLinkProps = ComponentProps<typeof Link>;

export default function PrimaryInnerLink({
  className = "",
  ...props
}: PrimaryInnerLinkProps) {
  return (
    <Link
      className={`${styles.primary_inner_link} ${className}`.trim()}
      {...props}
    />
  );
}
