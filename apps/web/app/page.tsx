import { copy } from '@diya/core';

const PLAY = 'https://play.google.com/store/apps/details?id=app.diya.diary';
const APPSTORE = 'https://apps.apple.com/app/diya'; // replace with the real App Store link after release

export default function Home() {
  return (
    <main className="wrap">
      <nav className="nav">
        <div className="logo">
          <img src="/diya-lit.webp" alt="" /> Diya
        </div>
        <a className="btn ghost" href={PLAY} style={{ height: 44 }}>
          Get the app
        </a>
      </nav>

      <section className="hero">
        <div>
          <h1>
            Keep the diya lit. <em>Together.</em>
          </h1>
          <p className="lead">
            A one-line diary you keep with your best friend. Your flame grows only on days you <b>both</b> write, and neither of you can
            ever read the other’s words.
          </p>
          <div className="cta">
            <a className="btn primary" href={PLAY}>
              ▶ Google Play
            </a>
            <a className="btn ghost" href={APPSTORE}>
              App Store
            </a>
          </div>
        </div>
        <div className="art">
          <img className="glow" src="/glow.png" alt="" />
          <img className="jodi" src="/jodi.webp" alt="Two smiling diyas sharing one flame" />
        </div>
      </section>

      <section className="cards">
        <div className="card">
          <h3>One line a day</h3>
          <p>No blank pages. Type or speak a single line, and your diya lights up.</p>
        </div>
        <div className="card">
          <h3>Better with your bestie</h3>
          <p>A shared streak that only grows when you both show up. Miss a day? Your flame dims, and an oil refill can save it.</p>
        </div>
        <div className="card">
          <h3>Private by design</h3>
          <p>Your words never leave your phone. Your friend only sees that you lit your diya, nothing else.</p>
        </div>
      </section>
      <p className="small" style={{ textAlign: 'center', marginTop: 60 }}>
        {copy.tagline}
      </p>
    </main>
  );
}
