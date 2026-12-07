import { Suspense } from "react";
import SignupForm from "@/components/tsx/login/signup-form";
import styles from "./signup.module.css";
import PrimaryInnerLink from "@/components/tsx/primary/primary-inner-link";
import LegalNotice from "@/components/tsx/login/legal-notice";

export default function SignupPage() {
  return (
    <div className={styles.signup_wrapper}>
      <div className={styles.signup_card}>
        <h1 className={styles.signup_title}>Criar conta</h1>
        <Suspense>
          <SignupForm />
        </Suspense>
        <LegalNotice />
        <p className={styles.login_prompt}>
          Já tem conta?{" "}
          <PrimaryInnerLink href="/login">Entrar</PrimaryInnerLink>
        </p>
      </div>
    </div>
  );
}
