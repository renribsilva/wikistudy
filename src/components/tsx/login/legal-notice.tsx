import styles from "./login.module.css";
import PrimaryInnerLink from "@/components/tsx/primary/primary-inner-link";

export default function LegalNotice() {
  return (
    <p className={styles.legal_notice}>
      Ao continuar, concordas com os nossos{" "}
      <PrimaryInnerLink href="/tos" className={styles.legal_link}>
        Termos de Serviço
      </PrimaryInnerLink>
      ,{" "}
      <PrimaryInnerLink href="/privacy" className={styles.legal_link}>
        Política de Privacidade
      </PrimaryInnerLink>{" "}
      e{" "}
      <PrimaryInnerLink href="/cookies" className={styles.legal_link}>
        Uso de cookies
      </PrimaryInnerLink>
      .
    </p>
  );
}
