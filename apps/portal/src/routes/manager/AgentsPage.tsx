import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { CountyPicker } from '../../components/CountyPicker.js';
import { api } from '../../lib/api.js';
import { formatNairobi } from '../../lib/format.js';
import { parseSheetTab } from '../../lib/sheet-tab.js';
import type {
  AgentView,
  County,
  PendingRegistration,
} from '../../lib/types.js';
import { dutyLabel } from '../../lib/duty.js';

function messageOf(caught: unknown): string {
  return caught instanceof Error ? caught.message : 'Something went wrong';
}

// Manager: approve new agents (choosing their counties, D31), change an
// agent's counties, link an agent to their Google Sheet tab (D58), or disable
// an agent. Rejecting a registration is the
// same as disabling it. The server enforces every rule.
export function AgentsPage() {
  const [pending, setPending] = useState<PendingRegistration[] | null>(null);
  const [agents, setAgents] = useState<AgentView[] | null>(null);
  const [counties, setCounties] = useState<County[]>([]);
  // Page-level problems (loading, reject, disable, re-enable) show at the
  // top. A failed save in an editor shows inside that editor, next to the
  // field, so it is seen even far down the list.
  const [error, setError] = useState<string | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  // The row being edited: a pending registration id or an agent userId.
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<string[]>([]);
  // The agent whose sheet tab is being edited, and the typed number.
  const [tabEditing, setTabEditing] = useState<string | null>(null);
  const [tabDraft, setTabDraft] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [p, a, c] = await Promise.all([
        api<PendingRegistration[]>('/agents/registrations'),
        api<AgentView[]>('/agents'),
        api<County[]>('/counties'),
      ]);
      setPending(p);
      setAgents(a);
      setCounties(c);
      setError(null);
    } catch (caught) {
      setError(messageOf(caught));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(
    action: () => Promise<unknown>,
    from: 'page' | 'editor' = 'page',
  ) {
    setBusy(true);
    setError(null);
    setEditorError(null);
    try {
      await action();
      setEditing(null);
      setTabEditing(null);
      await load();
    } catch (caught) {
      (from === 'editor' ? setEditorError : setError)(messageOf(caught));
    } finally {
      setBusy(false);
    }
  }

  // Only one editor is open at a time, so an editor error has one home.
  function startEdit(id: string, current: string[]) {
    setTabEditing(null);
    setEditorError(null);
    setEditing(id);
    setDraft(current);
  }

  function startTabEdit(agent: AgentView) {
    setEditing(null);
    setEditorError(null);
    setTabEditing(agent.userId);
    setTabDraft(agent.sheetTabId === null ? '' : String(agent.sheetTabId));
  }

  function closeEditors() {
    setEditing(null);
    setTabEditing(null);
    setEditorError(null);
  }

  const approve = (userId: string) =>
    run(
      () =>
        api(`/agents/${userId}/approve`, {
          method: 'POST',
          body: { countyIds: draft },
        }),
      'editor',
    );
  const saveCounties = (userId: string) =>
    run(
      () =>
        api(`/agents/${userId}/counties`, {
          method: 'PUT',
          body: { countyIds: draft },
        }),
      'editor',
    );
  const saveSheetTab = (userId: string) => {
    const parsed = parseSheetTab(tabDraft);
    if (!parsed.ok) {
      setEditorError(parsed.message);
      return Promise.resolve();
    }
    return run(
      () =>
        api(`/agents/${userId}/sheet-tab`, {
          method: 'PUT',
          body: { sheetTabId: parsed.value },
        }),
      'editor',
    );
  };
  const enable = (userId: string) =>
    run(() => api(`/agents/${userId}/enable`, { method: 'POST' }));
  const disable = (userId: string, label: string) => {
    if (!window.confirm(`${label}? They will no longer be able to sign in.`)) {
      return Promise.resolve();
    }
    return run(() => api(`/agents/${userId}/disable`, { method: 'POST' }));
  };

  const editor = (onSave: () => Promise<unknown>, saveLabel: string) => (
    <div className="editor">
      <CountyPicker counties={counties} selected={draft} onChange={setDraft} />
      {editorError && (
        <p className="error" role="alert">
          {editorError}
        </p>
      )}
      <div className="actions">
        <button
          type="button"
          className="primary"
          disabled={busy || draft.length === 0}
          onClick={() => void onSave()}
        >
          {saveLabel}
        </button>
        <button type="button" className="link" onClick={closeEditors}>
          Cancel
        </button>
      </div>
    </div>
  );

  return (
    <section>
      <h1>Agents</h1>
      <p className="page-intro">
        Approve new agents, choose the counties each one covers, and switch them
        on or off duty.
      </p>
      <p>
        <Link to="/manager/agents/report">Deliveries per agent</Link>
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {(!pending || !agents) && !error && <p className="status">Loading…</p>}

      {pending && (
        <>
          <h2>Waiting for approval ({pending.length})</h2>
          {pending.length === 0 && (
            <p className="muted">No new registrations.</p>
          )}
          <ul className="list">
            {pending.map((person) => (
              <li key={person.id} className="item">
                <div className="row">
                  <div>
                    <strong>{person.name}</strong>
                    <br />
                    <span className="muted">
                      {person.phone} · registered{' '}
                      {formatNairobi(person.createdAt)}
                    </span>
                  </div>
                  {editing !== person.id && (
                    <div className="actions">
                      <button
                        type="button"
                        className="primary"
                        onClick={() => startEdit(person.id, [])}
                      >
                        Choose counties
                      </button>
                      <button
                        type="button"
                        className="link"
                        disabled={busy}
                        onClick={() =>
                          void disable(person.id, `Reject ${person.name}`)
                        }
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
                {editing === person.id &&
                  editor(() => approve(person.id), 'Approve agent')}
              </li>
            ))}
          </ul>
        </>
      )}

      {agents && (
        <>
          <h2>Agents ({agents.length})</h2>
          {agents.length === 0 && <p className="muted">No agents yet.</p>}
          <ul className="list">
            {agents.map((agent) => (
              <li key={agent.userId} className="item">
                <div className="row">
                  <div>
                    <strong>{agent.displayName}</strong>{' '}
                    {(!agent.active || agent.status !== 'ACTIVE') && (
                      <span className="badge cancelled">Disabled</span>
                    )}
                    {agent.active && agent.status === 'ACTIVE' && (
                      <span
                        className={
                          agent.onDuty
                            ? 'badge delivered'
                            : 'badge unresponsive'
                        }
                      >
                        {dutyLabel(agent.onDuty)}
                      </span>
                    )}
                    <br />
                    <span className="muted">{agent.phone}</span>
                    <br />
                    <span className="muted">
                      {agent.counties.length > 0
                        ? agent.counties.map((c) => c.name).join(', ')
                        : 'No counties'}
                    </span>
                    <br />
                    <span className="muted">
                      {agent.sheetTabId === null
                        ? 'No sheet tab: orders are not written to the Google Sheet'
                        : `Sheet tab ${agent.sheetTabId}`}
                    </span>
                  </div>
                  {editing !== agent.userId && (
                    <div className="actions">
                      <button
                        type="button"
                        className="link"
                        onClick={() =>
                          startEdit(
                            agent.userId,
                            agent.counties.map((c) => c.id),
                          )
                        }
                      >
                        Edit counties
                      </button>
                      <button
                        type="button"
                        className="link"
                        onClick={() => startTabEdit(agent)}
                      >
                        Sheet tab
                      </button>
                      {agent.active && agent.status === 'ACTIVE' && (
                        <button
                          type="button"
                          className="link"
                          disabled={busy}
                          onClick={() =>
                            void run(() =>
                              api(`/agents/${agent.userId}/duty`, {
                                method: 'PUT',
                                body: { onDuty: !agent.onDuty },
                              }),
                            )
                          }
                        >
                          {agent.onDuty ? 'Set off duty' : 'Set on duty'}
                        </button>
                      )}
                      {agent.active && agent.status === 'ACTIVE' && (
                        <button
                          type="button"
                          className="link"
                          disabled={busy}
                          onClick={() =>
                            void disable(
                              agent.userId,
                              `Disable ${agent.displayName}`,
                            )
                          }
                        >
                          Disable
                        </button>
                      )}
                      {(!agent.active || agent.status !== 'ACTIVE') && (
                        <button
                          type="button"
                          className="link"
                          disabled={busy}
                          onClick={() => void enable(agent.userId)}
                        >
                          Re-enable
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {editing === agent.userId &&
                  editor(() => saveCounties(agent.userId), 'Save counties')}
                {tabEditing === agent.userId && (
                  <form
                    className="editor"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void saveSheetTab(agent.userId);
                    }}
                  >
                    <label className="field">
                      Tab number (the number after gid= in the tab&apos;s
                      address; leave empty for none)
                      <input
                        inputMode="numeric"
                        autoComplete="off"
                        value={tabDraft}
                        aria-invalid={editorError ? true : undefined}
                        aria-describedby={
                          editorError
                            ? `sheet-tab-error-${agent.userId}`
                            : undefined
                        }
                        onChange={(event) => setTabDraft(event.target.value)}
                      />
                    </label>
                    {editorError && (
                      <p
                        id={`sheet-tab-error-${agent.userId}`}
                        className="error"
                        role="alert"
                      >
                        {editorError}
                      </p>
                    )}
                    <div className="actions">
                      <button type="submit" className="primary" disabled={busy}>
                        Save tab
                      </button>
                      <button
                        type="button"
                        className="link"
                        onClick={closeEditors}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
