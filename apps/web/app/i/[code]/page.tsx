/**
 * Invite landing: https://diya.app/i/DIYA-XXXX
 * - If the app is installed, Android App Links / iOS Universal Links open it directly
 *   (see /.well-known files and app.json intentFilters / associatedDomains).
 * - Otherwise the visitor sees this page with store buttons and the code to type in.
 */
export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const clean = decodeURIComponent(code).toUpperCase().slice(0, 12);
  return (
    <main className="center">
      <div style={{ maxWidth: 420 }}>
        <img src="/jodi.webp" alt="" style={{ width: 220 }} />
        <h1 style={{ fontSize: 40, marginTop: 10 }}>
          You’re invited to <em>light it together</em>
        </h1>
        <p className="lead" style={{ fontSize: 17 }}>
          Your friend wants to keep a diya lit with you. One line a day each, and your words stay private.
        </p>
        <p className="small" style={{ marginTop: 26 }}>
          Your invite code
        </p>
        <div className="code">{clean}</div>
        <div className="cta" style={{ justifyContent: 'center' }}>
          <a className="btn primary" href={`diya://invite?code=${encodeURIComponent(clean)}`}>
            Open in Diya
          </a>
          <a className="btn ghost" href="https://play.google.com/store/apps/details?id=app.diya.diary">
            Get the app
          </a>
        </div>
      </div>
    </main>
  );
}
