export default function HomePage() {
  return (
    <main className="wrap hero">
      <p className="kicker">Boston Public Schools · Schools track</p>
      <h1>Photograph the problem. File the work order.</h1>
      <p className="lede">
        A staff member at Josiah Quincy Elementary takes a picture of something broken. The desk prefills the trade
        and the urgency, pins it on a floor schematic, and ranks it against the open queue. A person decides whether
        the job stays in-house or goes out for quotes.
      </p>
      <div className="actions">
        <a className="btn" href="/report?building=BPS-123&room=214">
          Report from Quincy
        </a>
        <a className="btn secondary" href="/admin?building=BPS-123">
          Open the facilities desk
        </a>
      </div>
      <div className="grid-2" style={{ marginTop: "1.5rem" }}>
        <section className="card">
          <p className="kicker">Demo school</p>
          <h2>Josiah Quincy Elementary</h2>
          <p>
            <span className="chip der">Derived</span> BPS-123, 885 Washington Street, Chinatown. Built 1976. 2015
            condition Fair. SY2026 enrollment on this row is 719. That same enrollment is also stored on Quincy Upper
            modulars (BPS-126). Do not add the two rows together.
          </p>
          <p className="small muted">
            GPS can confirm which building you are nearest. It cannot see a room. Floor and room come from a QR code
            or a tap on the schematic.
          </p>
        </section>
        <section className="card">
          <p className="kicker">What a person still does</p>
          <h2>No automatic award</h2>
          <p>
            The in-house or outsource line is a rule. The ticket file has no contractor column. Quotes come from a
            simulated roster. The lowest price is not always the lowest responsible price. An administrator approves
            or denies, and the audit log keeps the name, the time, and the reason.
          </p>
        </section>
      </div>
    </main>
  );
}
