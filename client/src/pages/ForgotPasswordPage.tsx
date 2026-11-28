import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { VerificationCodeInput } from '../components/auth/VerificationCodeInput';
import { ArrowLeft, CheckCircle2, KeyRound, Shield } from 'lucide-react';

import circularBuilding from '../assets/images/04-circular-building-sunset.webp';
import gbuLogo from '../assets/images/01-gbu-logo.png';

type ResetStep = 'IDENTIFIER' | 'VERIFICATION_CODE' | 'NEW_PASSWORD' | 'SUCCESS';

export const ForgotPasswordPage: React.FC = () => {
  const { forgotPassword, verifyResetCode, resetPassword } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<ResetStep>('IDENTIFIER');
  const [identifier, setIdentifier] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [devCode, setDevCode] = useState<string | undefined>(undefined);
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const extractError = (err: any, fallback: string) => {
    const serverMessage = err.response?.data?.message;
    if (typeof serverMessage === 'string' && serverMessage.trim().length > 0) {
      return serverMessage;
    }
    if (err.message && !err.response) {
      return 'Network error: Unable to connect to server. Please check your connection.';
    }
    return fallback;
  };

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) {
      setErrorMessage('Please enter your registered official email or Faculty ID.');
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const res = await forgotPassword(identifier.trim());
      if (res.success) {
        setMaskedEmail(res.maskedEmail || res.email || identifier);
        setDevCode(res.devCode);
        setStep('VERIFICATION_CODE');
      }
    } catch (err: any) {
      setErrorMessage(extractError(err, 'Unable to initiate password reset. Please check your details.'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyCode = async (code: string) => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const res = await verifyResetCode(identifier.trim(), code);
      if (res.success && res.resetToken) {
        setResetToken(res.resetToken);
        setStep('NEW_PASSWORD');
      }
    } catch (err: any) {
      setErrorMessage(extractError(err, 'Invalid or expired verification code. Please try again.'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendCode = async () => {
    try {
      const res = await forgotPassword(identifier.trim());
      if (res.devCode) setDevCode(res.devCode);
      setErrorMessage(null);
    } catch (err: any) {
      setErrorMessage(extractError(err, 'Failed to resend verification code.'));
      throw err;
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || !confirmPassword) {
      setErrorMessage('Please enter both New Password and Confirm Password.');
      return;
    }
    if (newPassword.length < 8) {
      setErrorMessage('Password must be at least 8 characters in length.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage('New Password and Confirm Password do not match.');
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const res = await resetPassword({
        resetToken,
        newPassword,
        confirmPassword,
      });
      if (res.success) {
        setStep('SUCCESS');
      }
    } catch (err: any) {
      setErrorMessage(extractError(err, 'Failed to reset password. Please request a new code.'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white flex">
      {/* Form Side */}
      <div className="flex-1 flex flex-col justify-between p-6 sm:p-10 lg:p-14 max-w-xl mx-auto w-full">
        <div>
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#737373] hover:text-[#1A1A1A] transition-colors focus-ring rounded-xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Sign In</span>
          </Link>
        </div>

        <div className="my-auto py-6">
          <div className="flex items-center gap-3 mb-6">
            <img src={gbuLogo} alt="GBU Logo" className="w-12 h-12 object-contain rounded-full shadow-xs" />
            <div>
              <span className="block text-xs font-bold uppercase tracking-wider text-gbu-maroon">
                Gautam Buddha University
              </span>
              <span className="block text-sm font-bold text-[#1A1A1A]">
                Faculty Subject Allocation Portal (GBU-FSAP)
              </span>
            </div>
          </div>

          {step === 'IDENTIFIER' && (
            <div>
              <div className="mb-5">
                <h1 className="text-xl font-editorial font-bold text-[#1A1A1A] flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-gbu-maroon" />
                  <span>Forgot Faculty Password</span>
                </h1>
                <p className="text-xs text-[#525252] mt-1 leading-relaxed">
                  Enter your registered faculty email or Faculty ID. We will send a 6-character Email Verification Code to verify your identity before resetting your password.
                </p>
              </div>

              {errorMessage && (
                <div role="alert" className="p-3 mb-4 rounded-xs text-xs font-medium bg-rose-50 border border-rose-300 text-rose-900">
                  {errorMessage}
                </div>
              )}

              <form onSubmit={handleRequestCode} className="space-y-4">
                <Input
                  label="Official Email or Faculty ID"
                  placeholder="e.g. anurag.sharma@gbu.ac.in or GBU-FAC-101"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  autoComplete="username"
                  required
                />

                <Button
                  type="submit"
                  variant="primary"
                  className="w-full"
                  isLoading={isLoading}
                  disabled={isLoading || !identifier.trim()}
                >
                  Send Verification Code
                </Button>
              </form>
            </div>
          )}

          {step === 'VERIFICATION_CODE' && (
            <div>
              <VerificationCodeInput
                onComplete={handleVerifyCode}
                onResend={handleResendCode}
                isLoading={isLoading}
                error={errorMessage}
                maskedEmail={maskedEmail}
                devCode={devCode}
                title="Verify Your Email"
                description={`Enter the 6-character password reset verification code sent to ${maskedEmail || 'your email'}.`}
                submitLabel="Verify Code"
              />

              <div className="mt-6 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setStep('IDENTIFIER');
                    setErrorMessage(null);
                  }}
                  className="text-xs text-[#737373] hover:text-[#1A1A1A] underline"
                >
                  &larr; Change Email or Faculty ID
                </button>
              </div>
            </div>
          )}

          {step === 'NEW_PASSWORD' && (
            <div>
              <div className="mb-5">
                <h1 className="text-xl font-editorial font-bold text-[#1A1A1A]">Set New Password</h1>
                <p className="text-xs text-[#525252] mt-1">
                  Email verified for <strong>{maskedEmail || identifier}</strong>. Enter and confirm your new password below.
                </p>
              </div>

              {errorMessage && (
                <div role="alert" className="p-3 mb-4 rounded-xs text-xs font-medium bg-rose-50 border border-rose-300 text-rose-900">
                  {errorMessage}
                </div>
              )}

              <form onSubmit={handleResetPassword} className="space-y-4">
                <Input
                  label="New Password (min 8 chars)"
                  type="password"
                  placeholder="Enter new strong password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                />

                <Input
                  label="Confirm Password"
                  type="password"
                  placeholder="Re-enter new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                />

                <Button
                  type="submit"
                  variant="primary"
                  className="w-full"
                  isLoading={isLoading}
                  disabled={isLoading || !newPassword || !confirmPassword}
                >
                  Update Password
                </Button>
              </form>
            </div>
          )}

          {step === 'SUCCESS' && (
            <div className="p-6 bg-emerald-50/70 border border-emerald-300 rounded-xs space-y-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <h1 className="text-lg font-editorial font-bold text-emerald-950">Password Updated Successfully</h1>
                  <p className="text-xs text-emerald-900 mt-1 leading-relaxed">
                    Your faculty account password has been reset. You can now sign in directly with your new password.
                  </p>
                </div>
              </div>

              <Button
                type="button"
                variant="primary"
                className="w-full"
                onClick={() => navigate('/login')}
              >
                Go to Sign In
              </Button>
            </div>
          )}

          <div className="mt-8 pt-5 border-t border-[#E5E5E5] text-xs text-[#737373] space-y-1.5">
            <p className="flex items-center gap-1.5 font-medium text-[#525252]">
              <Shield className="w-3.5 h-3.5 text-gbu-maroon" /> Faculty Account Recovery
            </p>
            <p>
              Password reset via email verification is available for active faculty accounts only. Super Admin credentials are managed through institutional system configuration.
            </p>
          </div>
        </div>

        <div className="text-xs text-[#A8A29E] pt-4">
          &copy; 2026 Gautam Buddha University &bull; School of ICT
        </div>
      </div>

      {/* Split-Screen Panel */}
      <div className="hidden lg:block lg:w-1/2 relative bg-stone-900 overflow-hidden">
        <img
          src={circularBuilding}
          alt="Gautam Buddha University Circular Campus Building at Sunset"
          className="w-full h-full object-cover object-center opacity-85"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-stone-950/80 via-transparent to-stone-900/30" />
        <div className="absolute bottom-8 left-8 right-8 text-white">
          <span className="text-xs font-semibold tracking-wider text-gbu-maroon-300 uppercase block mb-1">
            Campus Architecture &bull; Gautam Buddha University
          </span>
          <h2 className="text-2xl font-editorial font-bold">
            Sandstone Excellence, Computational Precision
          </h2>
          <p className="text-xs text-stone-300 mt-2 max-w-md leading-relaxed">
            School of Information and Communication Technology — Automated First-Come-First-Serve Faculty Allocation System.
          </p>
        </div>
      </div>
    </div>
  );
};

