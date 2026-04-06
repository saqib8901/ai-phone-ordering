import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';

export default function Tenants() {
  const [tenants, setTenants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getTenants()
      .then((data) => setTenants(data.tenants || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="page">
        <div className="page-header">
          <h1>Your Tenants</h1>
        </div>
        <div className="loading-state">Loading tenants...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page">
        <div className="page-header">
          <h1>Your Tenants</h1>
        </div>
        <div className="error-state">{error}</div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-header">
        <h1>Your Tenants</h1>
        <p className="page-subtitle">{tenants.length} tenant{tenants.length !== 1 ? 's' : ''} assigned to your organization</p>
      </div>

      {tenants.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="3" width="20" height="14" rx="2" />
              <path d="M8 21h8" />
              <path d="M12 17v4" />
            </svg>
          </div>
          <h3>No tenants assigned</h3>
          <p>Your administrator hasn't assigned any tenants to your organization yet.</p>
        </div>
      ) : (
        <div className="tenants-grid">
          {tenants.map((tenant) => (
            <div key={tenant.id} className="tenant-card">
              <div className="tenant-card-header">
                <div className="tenant-type-badge">{tenant.businessType || 'general'}</div>
                <div className={`tenant-status ${tenant.status}`}>{tenant.status}</div>
              </div>
              <h3 className="tenant-name">{tenant.businessName}</h3>
              <p className="tenant-template">Template: {tenant.agentTemplateKey || 'general'}</p>
              <div className="tenant-prompt-preview">
                {tenant.agentCustomPrompt
                  ? tenant.agentCustomPrompt.substring(0, 120) + (tenant.agentCustomPrompt.length > 120 ? '...' : '')
                  : 'No custom prompt configured'}
              </div>
              <div className="tenant-card-actions">
                <Link to={`/tenants/${tenant.id}/prompt`} className="tenant-edit-btn">
                  Edit Prompt
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12h14" />
                    <path d="m12 5 7 7-7 7" />
                  </svg>
                </Link>
                <Link to={`/tenants/${tenant.id}/recordings`} className="tenant-recordings-btn">
                  Recordings
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                    <line x1="12" x2="12" y1="19" y2="22" />
                  </svg>
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
