export const API = 'http://localhost:3000';

export const getToken = () => localStorage.getItem('token');
export const getRole = () => localStorage.getItem('role');

export const isAdmin = () => !!getToken() && getRole() === 'Admin';
// staff + admin: verify documents, change status
export const canReview = () => !!getToken() && ['Staff', 'Admin'].includes(getRole());
// student + admin: apply, upload documents
export const canApply = () => !!getToken() && ['Student', 'Admin'].includes(getRole());

export function authFetch(url, options = {}) {
  return fetch(url, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: `Bearer ${getToken()}`,
    },
  });
}