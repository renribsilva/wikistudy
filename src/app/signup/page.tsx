import { Suspense } from "react";
import SignupForm from "@/components/tsx/routes/login-signup/signup-form";
import styles from "./signup.module.css";
import LegalNotice from "@/components/tsx/routes/login-signup/legal-notice";
import PrimaryInnerLink from "@/components/tsx/buttons/primary/primary-inner-link";
import { Card } from "@/components/tsx/snacks/card";

export default function SignupPage() {
  return (
    <div className={styles.signup_wrapper}>
      <Card className={styles.signup_card}>
        <h1 className={styles.signup_title}>Criar conta</h1>
        <Suspense>
          <SignupForm />
        </Suspense>
        <LegalNotice />
        <p className={styles.login_prompt}>
          Já tem conta?{" "}
          <PrimaryInnerLink href="/login">Entrar</PrimaryInnerLink>
        </p>
      </Card>
    </div>
  );
}
