import styles from "./snacks.module.css";
import ButtonSpinner from "./button-spiner";

export default function LoadingDefault() {
  return (
    <div className={styles.loading_center}>
      <ButtonSpinner />
    </div>
  );
}
