import styles from "./Footer.module.css";

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={`wrap ${styles.row}`}>
        <p>
          T-Closest: K-Dimensional Proximity Analysis. Course project for CS3212 Design and Analysis of
          Algorithms, Vishwakarma Institute of Technology.
        </p>
        <p>
          Song data: Spotify Tracks Dataset, with audio features published by Spotify.
        </p>
      </div>
    </footer>
  );
}
