import { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../services/api';

export default function TenantPrompt() {
  const { id } = useParams();
  const [tenant, setTenant] = useState(null);
  const [prompt, setPrompt] = useState('');
  const [savedPrompt, setSavedPrompt] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState('');
  const [error, setError] = useState('');
  const textareaRef = useRef(null);

  useEffect(() => {
    api.getTenant(id)
      .then((data) => {
        setTenant(data.tenant);
        const p = data.tenant.agentCustomPrompt || '';
        setPrompt(p);
        setSavedPrompt(p);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  const hasChanges = prompt !== savedPrompt;

  const handleSave = async () => {
    setSaving(true);
    setSaveStatus('');
    try {
      await api.updateCustomPrompt(id, prompt);
      setSavedPrompt(prompt);
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus(''), 3000);
    } catch (err) {
      setSaveStatus('error');
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleKeyDown = (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 's') {
      e.preventDefault();
      if (hasChanges && !saving) {
        handleSave();
      }
    }
    // Tab inserts spaces instead of changing focus
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = e.target.selectionStart;
      const end = e.target.selectionEnd;
      const newValue = prompt.substring(0, start) + '  ' + prompt.substring(end);
      setPrompt(newValue);
      requestAnimationFrame(() => {
        e.target.selectionStart = e.target.selectionEnd = start + 2;
      });
    }
  };

  if (loading) {
    return (
      <div className="page">
        <div className="loading-state">Loading tenant...</div>
      </div>
    );
  }

  if (error && !tenant) {
    return (
      <div className="page">
        <div className="error-state">{error}</div>
      </div>
    );
  }

  return (
    <div className="page prompt-page">
      <div className="page-header">
        <div className="breadcrumb">
          <Link to="/tenants" className="breadcrumb-link">Tenants</Link>
          <span className="breadcrumb-sep">/</span>
          <span className="breadcrumb-current">{tenant?.businessName}</span>
        </div>
        <div className="prompt-header-row">
          <div>
            <h1>Agent Prompt</h1>
            <p className="page-subtitle">
              Customize the AI agent's behavior for {tenant?.businessName}
            </p>
          </div>
          <div className="prompt-actions">
            {saveStatus === 'saved' && (
              <span className="save-indicator saved">Saved</span>
            )}
            {saveStatus === 'error' && (
              <span className="save-indicator error">Error saving</span>
            )}
            <button
              className="save-btn"
              onClick={handleSave}
              disabled={!hasChanges || saving}
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>

      <div className="prompt-editor-container">
        <div className="editor-toolbar">
          <span className="editor-label">Custom Prompt</span>
          <span className="editor-hint">Cmd+S to save</span>
          <span className="char-count">{prompt.length} chars</span>
        </div>
        <textarea
          ref={textareaRef}
          className="prompt-editor"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={"Enter custom instructions for the AI agent...\n\nExample:\n- Always greet the caller by saying 'Welcome to [Business Name]'\n- If asked about pricing, mention our current promotion\n- Transfer emergency calls to the manager immediately"}
          spellCheck={false}
        />
        {hasChanges && (
          <div className="unsaved-indicator">Unsaved changes</div>
        )}
      </div>

      <div className="prompt-info">
        <div className="info-card">
          <h4>About Custom Prompts</h4>
          <p>The custom prompt is appended to the AI agent's base instructions. Use it to:</p>
          <ul>
            <li>Define specific greeting scripts</li>
            <li>Set business-specific rules and policies</li>
            <li>Customize how the agent handles common scenarios</li>
            <li>Add promotional messages or seasonal information</li>
          </ul>
        </div>
        <div className="info-card">
          <h4>Tenant Details</h4>
          <dl className="detail-list">
            <dt>Business Name</dt>
            <dd>{tenant?.businessName}</dd>
            <dt>Type</dt>
            <dd>{tenant?.businessType || 'general'}</dd>
            <dt>Agent Template</dt>
            <dd>{tenant?.agentTemplateKey || 'general'}</dd>
            <dt>Status</dt>
            <dd><span className={`status-badge ${tenant?.status}`}>{tenant?.status}</span></dd>
          </dl>
        </div>
      </div>
    </div>
  );
}
