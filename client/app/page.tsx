import '@fontsource-variable/inter-tight';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/newsreader';
import { Boot } from '@/components/signal/boot';
import { Hero } from '@/components/signal/hero';
import { Backdrop, Closing, Nav, Proof, Questions, Reach, Score, Trace } from '@/components/signal/sections';
import styles from '@/components/signal/signal.module.css';
import { DEFAULT_INSTALL_TARGET as installTarget } from '@/components/blueprint/live-data';

export default function HomePage() {
  return (
    <div className={styles.root}>
      <Boot />
      <Backdrop />
      <Nav installTarget={installTarget} />
      <main>
        <Hero installTarget={installTarget} />
        <Reach />
        <Trace />
        <Score />
        <Proof />
        <Questions />
        <Closing installTarget={installTarget} />
      </main>
    </div>
  );
}
