import PageHead from "./PageHead.jsx";
import Legacy from "./Legacy.jsx";

export default function SectionPage({ view }) {
  return (
    <section className="sect">
      <PageHead k={view} />
      <div className="lg-panel">
        <Legacy view={view} />
      </div>
    </section>
  );
}
