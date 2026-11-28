import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ForgotPasswordPage } from '../pages/ForgotPasswordPage';
import { AuthProvider } from '../context/AuthContext';
import { apiClient } from '../api/client';

vi.mock('../api/client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock('../api/socket', () => ({
  reconnectSocketWithToken: vi.fn(),
}));

describe('ForgotPasswordPage Flow Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('walks through email request, 6-char code verification, and setting a new password', async () => {
    const postMock = vi.mocked(apiClient.post);
    postMock
      .mockResolvedValueOnce({
        data: {
          success: true,
          maskedEmail: 'a***@gbu.ac.in',
          devCode: 'GBU7KQ',
        },
      })
      .mockResolvedValueOnce({
        data: {
          success: true,
          resetToken: 'reset-jwt-token',
        },
      })
      .mockResolvedValueOnce({
        data: {
          success: true,
          message: 'Password reset successful',
        },
      });

    render(
      <MemoryRouter>
        <AuthProvider>
          <ForgotPasswordPage />
        </AuthProvider>
      </MemoryRouter>
    );

    // Step 1: Enter email / Faculty ID
    fireEvent.change(screen.getByPlaceholderText(/anurag\.sharma@gbu\.ac\.in/i), {
      target: { value: 'anurag.sharma@gbu.ac.in' },
    });
    fireEvent.click(screen.getByRole('button', { name: /send verification code/i }));

    await waitFor(() => {
      expect(screen.getByText(/verify your email/i)).toBeInTheDocument();
    });
    expect(postMock).toHaveBeenCalledWith('/auth/forgot-password', {
      identifier: 'anurag.sharma@gbu.ac.in',
    });

    // Step 2: Enter 6-character code
    const cells = screen.getAllByRole('textbox');
    expect(cells).toHaveLength(6);
    'GBU7KQ'.split('').forEach((char, idx) => {
      fireEvent.change(cells[idx], { target: { value: char } });
    });

    await waitFor(() => {
      expect(screen.getByText(/set new password/i)).toBeInTheDocument();
    });
    expect(postMock).toHaveBeenCalledWith('/auth/verify-reset-code', {
      identifier: 'anurag.sharma@gbu.ac.in',
      code: 'GBU7KQ',
    });

    // Step 3: Mismatch validation then successful password reset
    fireEvent.change(screen.getByPlaceholderText(/enter new strong password/i), {
      target: { value: 'NewPassword123!' },
    });
    fireEvent.change(screen.getByPlaceholderText(/re-enter new password/i), {
      target: { value: 'DifferentPassword!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /update password/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/do not match/i);

    fireEvent.change(screen.getByPlaceholderText(/re-enter new password/i), {
      target: { value: 'NewPassword123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() => {
      expect(screen.getByText(/password updated successfully/i)).toBeInTheDocument();
    });
    expect(postMock).toHaveBeenCalledWith('/auth/reset-password', {
      resetToken: 'reset-jwt-token',
      newPassword: 'NewPassword123!',
      confirmPassword: 'NewPassword123!',
    });
  });
});

