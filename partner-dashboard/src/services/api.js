const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000';

class ApiService {
  constructor() {
    this.baseUrl = API_BASE;
  }

  getToken() {
    return localStorage.getItem('partner_token');
  }

  setToken(token) {
    localStorage.setItem('partner_token', token);
  }

  clearToken() {
    localStorage.removeItem('partner_token');
  }

  async request(endpoint, options = {}) {
    const token = this.getToken();
    const headers = {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...options.headers,
    };

    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      ...options,
      headers,
    });

    if (response.status === 401) {
      this.clearToken();
      window.location.href = '/login';
      throw new Error('Session expired');
    }

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Request failed');
    }

    return data;
  }

  // Auth
  async login(email, password) {
    const data = await this.request('/api/partner/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (data.token) {
      this.setToken(data.token);
    }
    return data;
  }

  async getMe() {
    return this.request('/api/partner/auth/me');
  }

  async verifyToken() {
    return this.request('/api/partner/auth/verify');
  }

  // Tenants
  async getTenants() {
    return this.request('/api/partner/tenants');
  }

  async getTenant(id) {
    return this.request(`/api/partner/tenants/${id}`);
  }

  async updateCustomPrompt(tenantId, customPrompt) {
    return this.request(`/api/partner/tenants/${tenantId}/custom-prompt`, {
      method: 'PUT',
      body: JSON.stringify({ customPrompt }),
    });
  }

  // Calls
  async getCalls() {
    return this.request('/api/partner/calls');
  }

  async getCallsByTenant(tenantId) {
    return this.request(`/api/partner/calls/${tenantId}`);
  }

  // Recordings
  async getRecordingsByTenant(tenantId) {
    return this.request(`/api/partner/tenants/${tenantId}/recordings`);
  }

  getRecordingAudioUrl(callSid) {
    const token = this.getToken();
    return `${this.baseUrl}/api/partner/recordings/${callSid}/audio?token=${token}`;
  }
}

const api = new ApiService();
export default api;
