import axios from 'axios'

const api = axios.create({
  baseURL: '/api/backend',
  headers: {
    'Content-Type': 'application/json',
  },
})

// Add request interceptor to include tenant ID from session if available
api.interceptors.request.use(
  (config) => {
    // Tenant ID will be handled by backend session
    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

// Add response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Redirect to login if unauthorized
      window.location.href = '/auth/login'
    }
    return Promise.reject(error)
  }
)

export default api
