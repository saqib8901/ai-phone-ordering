import { useState, useEffect } from 'react';
import api from '../services/api';

function formatDuration(seconds) {
  if (!seconds) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatDate(timestamp) {
  if (!timestamp) return '-';
  const d = new Date(typeof timestamp === 'number' ? timestamp : timestamp);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function getStatusColor(status) {
  switch (status) {
    case 'completed': return 'status-completed';
    case 'failed': return 'status-failed';
    case 'escalated': return 'status-escalated';
    default: return 'status-default';
  }
}

export default function CallLogs() {
  const [calls, setCalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    api.getCalls()
      .then((data) => setCalls(data.calls || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const filteredCalls = filter === 'all'
    ? calls
    : calls.filter((c) => c.finalStatus === filter);

  if (loading) {
    return (
      <div className="page">
        <div className="page-header">
          <h1>Call Logs</h1>
        </div>
        <div className="loading-state">Loading call logs...</div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-header">
        <h1>Call Logs</h1>
        <p className="page-subtitle">{calls.length} total calls across your tenants</p>
      </div>

      {error && <div className="error-message">{error}</div>}

      <div className="calls-toolbar">
        <div className="filter-tabs">
          {['all', 'completed', 'failed', 'escalated'].map((f) => (
            <button
              key={f}
              className={`filter-tab ${filter === f ? 'active' : ''}`}
              onClick={() => setFilter(f)}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
              {f === 'all' ? ` (${calls.length})` : ` (${calls.filter((c) => c.finalStatus === f).length})`}
            </button>
          ))}
        </div>
      </div>

      {filteredCalls.length === 0 ? (
        <div className="empty-state">
          <h3>No calls found</h3>
          <p>{filter === 'all' ? 'No call logs available yet.' : `No ${filter} calls.`}</p>
        </div>
      ) : (
        <div className="calls-table-wrapper">
          <table className="calls-table">
            <thead>
              <tr>
                <th>Status</th>
                <th>Caller</th>
                <th>Duration</th>
                <th>Date</th>
                <th>Tenant</th>
              </tr>
            </thead>
            <tbody>
              {filteredCalls.map((call) => (
                <tr key={call.callSid}>
                  <td>
                    <span className={`call-status ${getStatusColor(call.finalStatus)}`}>
                      {call.finalStatus || 'unknown'}
                    </span>
                  </td>
                  <td className="caller-phone">{call.customerPhone || '-'}</td>
                  <td>{formatDuration(call.durationSeconds)}</td>
                  <td>{formatDate(call.createdAt)}</td>
                  <td className="tenant-id">Tenant #{call.tenantId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
