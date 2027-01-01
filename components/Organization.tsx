import styles from "./Organization.module.css";

// The ID of the organization, for the corner opposite the logo.
export default function Organization({ id }: { id: string }) {
  return <p className={styles.organization}>{`ID ${id}`}</p>;
}
