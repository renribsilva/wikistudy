"use client";

import styles from "./snacks.module.css";
import ButtonSpinner from "./button-spiner";
import { useSidebar } from "@/providers/sidebar-provider";

export default function LoadingDefault() {
  const { isExpanded } = useSidebar();

  return (
    <div
      className={`${styles.loading_center} ${
        isExpanded ? styles.loading_center_expanded : ""
      }`}
    >
      <ButtonSpinner />
    </div>
  );
}
