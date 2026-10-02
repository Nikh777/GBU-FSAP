import axios from 'axios';

export const apiClient = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach JWT token to all outgoing requests
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('gbu_auth_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Intercept responses for session expiration
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && error.response?.data?.error === 'TOKEN_EXPIRED') {
      localStorage.removeItem('gbu_auth_token');
      localStorage.removeItem('gbu_user');
      window.dispatchEvent(new Event('gbu_auth_expired'));
    }
    return Promise.reject(error);
  }
);
