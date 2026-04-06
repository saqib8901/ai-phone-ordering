import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../services/api';

function formatDuration(seconds) {
  if (!seconds) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatDate(timestamp) {
  if (!timestamp) return '-';
  const d = new Date(timestamp);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function TenantRecordings() {
  const { id } = useParams();
  const [tenant, setTenant] = useState(null);
  const [recordings, setRecordings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api.getTenant(id),
      api.getRecordingsByTenant(id),
    ])
      .then(([tenantData, recData]) => {
        setTenant(tenantData.tenant);
        setRecordings(recData.recordings || []);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="page">
        <div className="page-header">
          <h1>Call Recordings</h1>
        </div>
        <div className="loading-state">Loading recordings...</div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <Link to="/tenants" className="back-link">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m12 19-7-7 7-7" />
              <path d="M19 12H5" />
            </svg>
            Back to Tenants
          </Link>
          <h1>{tenant?.businessName || `Tenant #${id}`} — Recordings</h1>
          <p className="page-subtitle">{recordings.length} recording{recordings.length !== 1 ? 's' : ''}</p>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      {recordings.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" x2="12" y1="19" y2="22" />
            </svg>
          </div>
          <h3>No recordings yet</h3>
          <p>Call recordings will appear here once customers start calling.</p>
        </div>
      ) : (
        <div className="recordings-list">
          {recordings.map((rec) => (
            <div key={rec.callSid} className="recording-card">
              <div className="recording-meta">
                <span className="recording-phone">{rec.customerPhone || 'Unknown caller'}</span>
                <span className="recording-duration">{formatDuration(rec.duration)}</span>
                <span className="recording-date">{formatDate(rec.createdAt)}</span>
                {rec.callStatus && (
                  <span className={`call-status status-${rec.callStatus}`}>{rec.callStatus}</span>
                )}
              </div>
              <audio
                controls
                preload="none"
                src={api.getRecordingAudioUrl(rec.callSid)}
                className="recording-player"
              >
                Your browser does not support audio playback.
              </audio>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
