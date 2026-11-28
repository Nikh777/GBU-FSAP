import React, { useRef, useState, useEffect } from 'react';
import { Button } from '../common/Button';

interface VerificationCodeInputProps {
  onComplete: (code: string) => void;
  onResend: () => Promise<void>;
  isLoading?: boolean;
  error?: string | null;
  maskedEmail?: string;
  devCode?: string;
  title?: string;
  description?: string;
  submitLabel?: string;
}

export const VerificationCodeInput: React.FC<VerificationCodeInputProps> = ({
  onComplete,
  onResend,
  isLoading = false,
  error = null,
  maskedEmail,
  devCode,
  title = 'Enter Email Verification Code',
  description,
  submitLabel = 'Verify & Access Portal',
}) => {
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [cooldown, setCooldown] = useState(60);
  const [resending, setResending] = useState(false);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Focus the first cell on mount
  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  // 60-second cooldown timer
  useEffect(() => {
    if (cooldown <= 0) return;
    const interval = setInterval(() => {
      setCooldown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [cooldown]);

  const handleChange = (index: number, value: string) => {
    const val = value.toUpperCase().trim();
    if (!val) {
      const newDigits = [...digits];
      newDigits[index] = '';
      setDigits(newDigits);
      return;
    }

    // Only alphanumeric
    const char = val.slice(-1);
    if (!/^[A-Z0-9]$/.test(char)) return;

    const newDigits = [...digits];
    newDigits[index] = char;
    setDigits(newDigits);

    // Auto-advance focus to next cell
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    // If all cells are filled, trigger completion
    const fullCode = newDigits.join('');
    if (fullCode.length === 6 && !newDigits.includes('')) {
      onComplete(fullCode);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        inputRefs.current[index - 1]?.focus();
      } else {
        const newDigits = [...digits];
        newDigits[index] = '';
        setDigits(newDigits);
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!pasted) return;

    const newDigits = [...digits];
    for (let i = 0; i < 6; i++) {
      newDigits[i] = pasted[i] || '';
    }
    setDigits(newDigits);

    const focusIndex = Math.min(pasted.length, 5);
    inputRefs.current[focusIndex]?.focus();

    if (newDigits.join('').length === 6 && !newDigits.includes('')) {
      onComplete(newDigits.join(''));
    }
  };

  const handleResendClick = async () => {
    if (cooldown > 0 || resending) return;
    setResending(true);
    try {
      await onResend();
      setCooldown(60);
      setDigits(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="w-full">
      <div className="text-center mb-6">
        <h2 className="text-xl font-editorial font-bold text-[#1A1A1A]">{title}</h2>
        <p className="text-xs text-[#525252] mt-1.5 leading-relaxed">
          {description || (
            <>
              Please enter the 6-character uppercase verification code sent to your official university email{' '}
              <strong className="text-[#1A1A1A] font-semibold">{maskedEmail || 'address'}</strong>.
            </>
          )}
        </p>

        {/* Development Helper Badge if devCode present */}
        {devCode && (
          <div className="mt-3 py-1.5 px-3 bg-amber-50 border border-amber-200 rounded-xs text-xs text-amber-900 inline-block font-mono">
            Development Mode Code: <strong>{devCode}</strong>
          </div>
        )}
      </div>

      {/* 6 character cells */}
      <div className="flex justify-center gap-2.5 sm:gap-3 mb-6" onPaste={handlePaste}>
        {digits.map((digit, idx) => (
          <input
            key={idx}
            ref={(el) => {
              inputRefs.current[idx] = el;
            }}
            type="text"
            maxLength={1}
            value={digit}
            onChange={(e) => handleChange(idx, e.target.value)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            disabled={isLoading}
            aria-label={`Character ${idx + 1} of verification code`}
            className={`w-11 h-13 sm:w-12 sm:h-14 text-center text-xl sm:text-2xl font-mono font-bold uppercase rounded-xs border transition-all duration-150 focus-ring ${
              error
                ? 'border-rose-400 bg-rose-50/50 text-rose-900'
                : digit
                ? 'border-gbu-maroon bg-gbu-maroon-50/30 text-gbu-maroon'
                : 'border-[#D6D3D1] bg-white text-[#1A1A1A] hover:border-[#A8A29E]'
            }`}
          />
        ))}
      </div>

      {error && (
        <div role="alert" className="text-xs text-rose-600 text-center font-medium mb-4">
          {error}
        </div>
      )}

      <Button
        variant="primary"
        className="w-full"
        isLoading={isLoading}
        disabled={digits.join('').length !== 6 || isLoading}
        onClick={() => onComplete(digits.join(''))}
      >
        {submitLabel}
      </Button>

      <div className="mt-6 text-center text-xs text-[#525252]">
        Didn't receive the email verification code?{' '}
        {cooldown > 0 ? (
          <span className="text-[#737373] font-medium">Resend in {cooldown}s</span>
        ) : (
          <button
            type="button"
            onClick={handleResendClick}
            disabled={resending}
            className="text-gbu-maroon font-semibold hover:underline focus-ring p-0.5 rounded-xs"
          >
            {resending ? 'Sending...' : 'Resend Verification Code'}
          </button>
        )}
      </div>
    </div>
  );
};
