import '@fontsource-variable/inter-tight';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/newsreader';
import { Boot } from '@/components/signal/boot';
import { Hero } from '@/components/signal/hero';
import { Nav } from '@/components/signal/nav';
import { Closing, Footer, Proof, Questions, Reach, Score, Source, Trace } from '@/components/signal/sections';
import { Stage } from '@/components/signal/stage';
import { DEFAULT_INSTALL_TARGET as installTarget } from '@/components/blueprint/live-data';

export default function HomePage() {
  return (
    <Stage>
      <Boot />
      <Nav installTarget={installTarget} />
      <main>
        <Hero installTarget={installTarget} />
        <Reach />
        <Trace />
        <Score />
        <Proof />
        <Source />
        <Questions />
        <Closing installTarget={installTarget} />
      </main>
      <Footer />
    </Stage>
  );
}
