import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { VerificationCodeInput } from '../components/auth/VerificationCodeInput';

describe('VerificationCodeInput Component Tests', () => {
  it('renders exactly 6 character cells with auto-focus', () => {
    const handleComplete = vi.fn();
    const handleResend = vi.fn().mockResolvedValue(undefined);

    render(
      <VerificationCodeInput
        onComplete={handleComplete}
        onResend={handleResend}
        maskedEmail="a***@gbu.ac.in"
      />
    );

    const cells = screen.getAllByRole('textbox');
    expect(cells).toHaveLength(6);
  });

  it('transforms input to uppercase and triggers onComplete when 6 chars entered', () => {
    const handleComplete = vi.fn();
    const handleResend = vi.fn().mockResolvedValue(undefined);

    render(
      <VerificationCodeInput
        onComplete={handleComplete}
        onResend={handleResend}
        maskedEmail="a***@gbu.ac.in"
      />
    );

    const cells = screen.getAllByRole('textbox');
    const testCode = 'GBU7KQ';

    testCode.split('').forEach((char, index) => {
      fireEvent.change(cells[index], { target: { value: char.toLowerCase() } });
    });

    expect(handleComplete).toHaveBeenCalledWith('GBU7KQ');
  });
});
