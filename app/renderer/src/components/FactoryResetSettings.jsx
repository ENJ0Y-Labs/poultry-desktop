import { useEffect, useState } from "react";
import { factoryResetApi } from "../services/api.js";

export default function FactoryResetSettings({ userRole }) {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [pinConfirmation, setPinConfirmation] = useState("");
  const [confirmation, setConfirmation] = useState("");

  useEffect(() => {
    if (userRole !== "ADMINISTRATOR") return;
    let active = true;
    factoryResetApi.status()
      .then(value => { if (active) setStatus(value); })
      .catch(cause => { if (active) setError(cause.message || "Factory reset status could not be loaded."); });
    return () => { active = false; };
  }, [userRole]);

  if (userRole !== "ADMINISTRATOR" || status?.isMainAdministrator !== true) return null;

  async function enrollPin(event) {
    event.preventDefault();
    setError("");
    if (pin !== pinConfirmation) {
      setError("The PIN entries do not match.");
      return;
    }
    setLoading(true);
    try {
      await factoryResetApi.enrollPin({ password, pin });
      setStatus({ ...status, pinConfigured: true, resetAvailable: true });
      setPassword("");
      setPin("");
      setPinConfirmation("");
    } catch (cause) {
      setError(cause.message || "The security PIN could not be saved.");
    } finally {
      setLoading(false);
    }
  }

  async function resetPomas(event) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const result = await factoryResetApi.reset({ password, pin, confirmation });
      if (!result?.reset || !result?.setupRequired) {
        throw new Error("Pomas did not confirm the factory reset.");
      }
      window.location.reload();
    } catch (cause) {
      setError(cause.message || "Pomas could not confirm the reset response. Reload the application to check whether first-run setup has started before retrying.");
      setLoading(false);
    }
  }

  return (
    <div className="subsection factory-reset-settings">
      <h3>Factory reset</h3>
      <p className="muted">Permanently clears farm records, user accounts, sessions, and application settings. Pomas keeps its database structure and creates a validated backup first.</p>
      {!status.pinConfigured ? (
        <form className="form-grid placeholder-form" onSubmit={enrollPin}>
          <p><strong>Set up the reset security PIN</strong></p>
          <label className="placeholder-field-label">Current account password<input placeholder="Current account password (required)" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} /></label>
          <label className="placeholder-field-label">New 6-digit PIN<input placeholder="New 6-digit PIN (required)" type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="new-password" required value={pin} onChange={event => setPin(event.target.value)} /></label>
          <label className="placeholder-field-label">Confirm 6-digit PIN<input placeholder="Confirm 6-digit PIN (required)" type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="new-password" required value={pinConfirmation} onChange={event => setPinConfirmation(event.target.value)} /></label>
          <button disabled={loading}>{loading ? "Saving PIN..." : "Set security PIN"}</button>
        </form>
      ) : (
        <form className="form-grid placeholder-form" onSubmit={resetPomas}>
          <p><strong>Confirm factory reset</strong></p>
          <label className="placeholder-field-label">Current account password<input placeholder="Current account password (required)" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} /></label>
          <label className="placeholder-field-label">Administrator security PIN<input placeholder="Administrator security PIN (required)" type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="current-password" required value={pin} onChange={event => setPin(event.target.value)} /></label>
          <label className="placeholder-field-label">Type RESET POMAS to continue<input placeholder="Type RESET POMAS (required)" required value={confirmation} onChange={event => setConfirmation(event.target.value)} /></label>
          <button type="submit" className="danger-button" disabled={loading || confirmation !== "RESET POMAS"}>{loading ? "Creating backup and resetting..." : "Create backup & reset Pomas"}</button>
        </form>
      )}
      {error && <p className="error-text" role="alert">{error}</p>}
    </div>
  );
}
