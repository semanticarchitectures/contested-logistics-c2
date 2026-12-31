import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Database, LogIn, X } from 'lucide-react';
import type { FoundryConnectionConfig } from '../osdk/client';

interface FoundryConfigDialogProps {
  open: boolean;
  config: FoundryConnectionConfig;
  onClose: () => void;
  onSave: (next: FoundryConnectionConfig) => void;
  onSignInOAuth?: () => void;
}

export function FoundryConfigDialog({
  open,
  config,
  onClose,
  onSave,
  onSignInOAuth,
}: FoundryConfigDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [draft, setDraft] = useState<FoundryConnectionConfig>(config);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    onSave(draft);
    onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      className="c2-dialog"
      style={{ width: 'min(540px, 94vw)' }}
      aria-labelledby="foundry-cfg-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={onClose}
    >
      <div className="dialog-head">
        <h1 id="foundry-cfg-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Database size={16} color="#a78bfa" aria-hidden="true" />
          Palantir Foundry OSDK v2 Connection
        </h1>
        <button type="button" className="btn btn-sm btn-icon" aria-label="Close dialog" onClick={onClose}>
          <X size={14} />
        </button>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="dialog-content">
          <div className="field">
            <label htmlFor="fc-mode">Connection Mode</label>
            <select
              id="fc-mode"
              className="select"
              value={draft.mode}
              onChange={(e) =>
                setDraft((d) => ({ ...d, mode: e.target.value as 'emulator' | 'foundry' }))
              }
              autoFocus
            >
              <option value="emulator">Local Foundry Ontology v2 Emulator + 50-UAV Live Sim (Recommended Demo)</option>
              <option value="foundry">Live Palantir Foundry Enrollment (@osdk/client + @osdk/oauth)</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="fc-rid">Ontology RID or API Name</label>
            <input
              id="fc-rid"
              type="text"
              className="input mono"
              value={draft.ontologyRid}
              onChange={(e) => setDraft((d) => ({ ...d, ontologyRid: e.target.value }))}
              required
            />
          </div>

          {draft.mode === 'foundry' && (
            <>
              <div className="field">
                <label htmlFor="fc-url">Foundry Enrollment URL</label>
                <input
                  id="fc-url"
                  type="url"
                  className="input mono"
                  placeholder="https://your-org.usw-3.palantirfoundry.com"
                  value={draft.foundryUrl}
                  onChange={(e) => setDraft((d) => ({ ...d, foundryUrl: e.target.value }))}
                  required
                />
              </div>

              <div className="form-grid">
                <div className="field">
                  <label htmlFor="fc-cid">Developer Console OAuth Client ID</label>
                  <input
                    id="fc-cid"
                    type="text"
                    className="input mono"
                    placeholder="Optional if using User Token"
                    value={draft.clientId}
                    onChange={(e) => setDraft((d) => ({ ...d, clientId: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="fc-redir">OAuth Redirect URL</label>
                  <input
                    id="fc-redir"
                    type="url"
                    className="input mono"
                    value={draft.redirectUrl}
                    onChange={(e) => setDraft((d) => ({ ...d, redirectUrl: e.target.value }))}
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="fc-tok">Static Developer User Token (Fastest Demo — No OAuth Redirect)</label>
                <input
                  id="fc-tok"
                  type="password"
                  className="input mono"
                  placeholder="Stored locally in browser only"
                  value={draft.bearerToken}
                  onChange={(e) => setDraft((d) => ({ ...d, bearerToken: e.target.value }))}
                />
              </div>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#cbd5e1', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={draft.useViteProxy}
                  onChange={(e) => setDraft((d) => ({ ...d, useViteProxy: e.target.checked }))}
                />
                Route requests through Vite local CORS proxy (requires VITE_FOUNDRY_USE_PROXY=true in .env)
              </label>

              {draft.clientId && !draft.bearerToken && onSignInOAuth && (
                <button
                  type="button"
                  className="btn btn-purple"
                  onClick={() => {
                    onSave(draft);
                    onSignInOAuth();
                  }}
                >
                  <LogIn size={14} aria-hidden="true" />
                  Sign in with Palantir Foundry OAuth
                </button>
              )}
            </>
          )}
        </div>

        <div className="dialog-footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Apply Connection Mode
          </button>
        </div>
      </form>
    </dialog>
  );
}
