import CodingSummary from "../components/CodingSummary";
import ContactFooter from "../components/ContactFooter";
import Hero from "../components/Hero";
import Intro from "../components/Intro";
import SkiingSummary from "../components/SkiingSummary";

export default function Home() {
  return (
    <div className="page">
      <main>
        <Hero />
        <Intro />
        <SkiingSummary />
        <CodingSummary />
      </main>
      <ContactFooter />
    </div>
  );
}
