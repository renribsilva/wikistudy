import type { Metadata } from "next";
import { confirmEmailVerification } from "@/app/lib/auth/verification-actions";
import PrimaryButton from "@/components/tsx/buttons/primary/primary-button";
import PrimaryInnerLink from "@/components/tsx/links/primary/primary-inner-link";
import { Card } from "@/components/tsx/snacks/card";
import styles from "./verify-email.module.css";

export const metadata: Metadata = {
  title: "Confirmar e-mail",
  robots: { index: false, follow: false },
};

/**
 * Página aberta pelo link do e-mail de confirmação.
 *
 * Abrir a página NÃO consome o token: só o clique no botão (um POST). Assim,
 * verificadores de links e antivírus de e-mail, que abrem URLs sozinhos, não
 * gastam o token antes de a pessoa usá-lo.
 */
export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  const rawToken = typeof token === "string" ? token.trim() : "";

  return (
    <div className={styles.verify_wrapper}>
      <Card className={styles.verify_card}>
        <h1 className={styles.verify_title}>Confirmar e-mail</h1>

        {rawToken ? (
          <form
            action={confirmEmailVerification}
            className={styles.verify_form}
          >
            <p>Clique no botão para confirmar o seu e-mail no WikiStudy.</p>
            <input type="hidden" name="token" value={rawToken} />
            <PrimaryButton type="submit">Confirmar e-mail</PrimaryButton>
          </form>
        ) : (
          <>
            <p role="alert" className={styles.verify_form_alert}>
              Link de confirmação inválido. Peça um novo na página de
              colaborador.
            </p>
            <PrimaryInnerLink
              href="/dashboard/settings/mediawiki"
              className={styles.verify_link}
            >
              Ir para a página de colaborador
            </PrimaryInnerLink>
          </>
        )}
      </Card>
    </div>
  );
}
