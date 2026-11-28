import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { VerificationCodeInput } from '../components/auth/VerificationCodeInput';
import { Shield, ArrowLeft, UserPlus, LogIn, CheckCircle2 } from 'lucide-react';

import circularBuilding from '../assets/images/04-circular-building-sunset.webp';
import gbuLogo from '../assets/images/01-gbu-logo.png';

interface LoginPageProps {
  initialMode?: 'SIGN_IN' | 'REGISTER';
}

export const LoginPage: React.FC<LoginPageProps> = ({ initialMode = 'SIGN_IN' }) => {
  const { login, register, verifyCode, resendCode } = useAuth();
  const navigate = useNavigate();

  // Mode & Step
  const [mode, setMode] = useState<'SIGN_IN' | 'REGISTER'>(initialMode);
  const [step, setStep] = useState<'CREDENTIALS' | 'VERIFICATION_CODE'>('CREDENTIALS');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Sign In state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Registration state
  const [name, setName] = useState('');
  const [regFacultyId, setRegFacultyId] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [department, setDepartment] = useState('School of Information and Communication Technology (ICT)');
  const [designation, setDesignation] = useState('Assistant Professor');
  const [phoneNumber, setPhoneNumber] = useState('');

  // Verification metadata
  const [maskedEmail, setMaskedEmail] = useState('');
  const [devCode, setDevCode] = useState<string | undefined>(undefined);

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier || !password) {
      setErrorMessage('Please enter your email or Faculty ID, and password.');
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const res = await login(identifier, password);
      if (res.success && !res.requiresVerification && res.token) {
        if (res.user?.role === 'SUPER ADMIN') {
          navigate('/admin');
        } else {
          navigate('/faculty/sheet');
        }
        return;
      }
      if (res.success && res.requiresVerification) {
        setMaskedEmail(res.maskedEmail || res.email);
        setDevCode(res.devCode);
        setStep('VERIFICATION_CODE');
      }
    } catch (err: any) {
      const serverMessage = err.response?.data?.message;
      const status = err.response?.status;
      let displayError = 'Invalid credentials. Please verify your email/ID and password.';

      if (typeof serverMessage === 'string' && serverMessage.trim().length > 0) {
        displayError = serverMessage;
      } else if (status === 404) {
        displayError = 'Authentication service endpoint not found (404).';
      } else if (status === 401) {
        displayError = 'Invalid email/Faculty ID or password. Please verify your credentials.';
      } else if (status === 403) {
        displayError = serverMessage || 'Your account is disabled. Please contact the administrator.';
      } else if (err.message && !err.response) {
        displayError = 'Network error: Unable to connect to server. Please check your network connection.';
      }
      setErrorMessage(displayError);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name || !regFacultyId || !regEmail || !regPassword || !confirmPassword) {
      setErrorMessage('Please fill in all required fields.');
      return;
    }

    if (regPassword !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    if (regPassword.length < 8) {
      setErrorMessage('Password must be at least 8 characters in length.');
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const res = await register({
        name,
        facultyId: regFacultyId,
        email: regEmail,
        password: regPassword,
        confirmPassword,
        department,
        designation,
        phoneNumber,
      });

      if (res.success && res.requiresVerification) {
        setIdentifier(regEmail);
        setMaskedEmail(res.maskedEmail || regEmail);
        setDevCode(res.devCode);
        setStep('VERIFICATION_CODE');
      }
    } catch (err: any) {
      console.error('[Registration Error]:', err.response?.status, err.response?.data || err.message);
      const serverMessage = err.response?.data?.message;
      const status = err.response?.status;
      let displayError = 'Registration failed. Please verify your details and try again.';

      if (typeof serverMessage === 'string' && serverMessage.trim().length > 0) {
        displayError = serverMessage;
      } else if (status === 404) {
        displayError = 'Registration service is unavailable (Endpoint not found 404). Please ensure backend is running.';
      } else if (status === 409) {
        displayError = serverMessage || 'An account with this Email or Faculty ID already exists.';
      } else if (status === 400) {
        displayError = serverMessage || 'Invalid registration details. Please review the form fields.';
      } else if (status === 500) {
        displayError = 'Registration service encountered a temporary error. Please try again or contact support.';
      } else if (err.message && !err.response) {
        displayError = 'Network error: Unable to connect to authentication server.';
      }

      setErrorMessage(displayError);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCodeComplete = async (code: string) => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const res = await verifyCode(identifier, code);
      if (res.success) {
        if (res.user.role === 'SUPER ADMIN') {
          navigate('/admin');
        } else {
          navigate('/faculty/sheet');
        }
      }
    } catch (err: any) {
      const serverMessage = err.response?.data?.message;
      const displayError = typeof serverMessage === 'string' && serverMessage.trim().length > 0
        ? serverMessage
        : 'Verification failed. Please check the code and try again.';
      setErrorMessage(displayError);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    try {
      const res = await resendCode(identifier);
      if (res.devCode) setDevCode(res.devCode);
      setErrorMessage(null);
    } catch (err: any) {
      const serverMessage = err.response?.data?.message;
      setErrorMessage(typeof serverMessage === 'string' && serverMessage.trim().length > 0 ? serverMessage : 'Failed to resend code.');
      throw err;
    }
  };

  return (
    <div className="min-h-screen bg-white flex">
      {/* Form Side */}
      <div className="flex-1 flex flex-col justify-between p-6 sm:p-10 lg:p-14 max-w-xl mx-auto w-full">
        {/* Top Navigation */}
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#737373] hover:text-[#1A1A1A] transition-colors focus-ring rounded-xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to University Portal</span>
          </Link>
        </div>

        {/* Main Content Area */}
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

          {step === 'CREDENTIALS' ? (
            <div>
              {/* Tab Navigation */}
              <div className="flex border-b border-[#E5E5E5] mb-6">
                <button
                  type="button"
                  onClick={() => {
                    setMode('SIGN_IN');
                    setErrorMessage(null);
                  }}
                  className={`pb-2.5 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-colors ${
                    mode === 'SIGN_IN'
                      ? 'border-gbu-maroon text-gbu-maroon'
                      : 'border-transparent text-[#737373] hover:text-[#1A1A1A]'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign In</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('REGISTER');
                    setErrorMessage(null);
                  }}
                  className={`pb-2.5 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-colors ${
                    mode === 'REGISTER'
                      ? 'border-gbu-maroon text-gbu-maroon'
                      : 'border-transparent text-[#737373] hover:text-[#1A1A1A]'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Register as Faculty</span>
                </button>
              </div>

              {errorMessage && (
                <div role="alert" className="p-3 mb-4 rounded-xs text-xs font-medium bg-rose-50 border border-rose-300 text-rose-900">
                  {errorMessage}
                </div>
              )}

              {mode === 'SIGN_IN' ? (
                /* ================= SIGN IN FORM ================= */
                <div>
                  <div className="mb-5">
                    <h1 className="text-xl font-editorial font-bold text-[#1A1A1A]">Sign In to Portal</h1>
                    <p className="text-xs text-[#525252] mt-1">
                      Enter your official email or Faculty ID and password to access your portal account.
                    </p>
                  </div>

                  <form onSubmit={handleCredentialsSubmit} className="space-y-4">
                    <Input
                      label="Official Email or Faculty ID"
                      placeholder="e.g. anurag.sharma@gbu.ac.in or GBU-FAC-101"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      autoComplete="username"
                      required
                    />

                    <div>
                      <Input
                        label="Password"
                        type="password"
                        placeholder="Enter your account password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="current-password"
                        required
                      />
                      <div className="mt-1.5 flex justify-end">
                        <Link
                          to="/forgot-password"
                          className="text-xs font-semibold text-gbu-maroon hover:underline focus-ring rounded-xs"
                        >
                          Forgot Password?
                        </Link>
                      </div>
                    </div>

                    <Button
                      type="submit"
                      variant="primary"
                      className="w-full mt-2"
                      isLoading={isLoading}
                      disabled={isLoading || !identifier || !password}
                    >
                      Sign In
                    </Button>
                  </form>

                  <div className="mt-6 pt-5 border-t border-[#E5E5E5] flex items-center justify-between text-xs">
                    <span className="text-[#525252]">New faculty member?</span>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('REGISTER');
                        setErrorMessage(null);
                      }}
                      className="font-semibold text-gbu-maroon hover:underline focus-ring rounded-xs"
                    >
                      Create Faculty Account &rarr;
                    </button>
                  </div>
                </div>
              ) : (
                /* ================= FACULTY REGISTRATION FORM ================= */
                <div>
                  <div className="mb-5">
                    <h1 className="text-xl font-editorial font-bold text-[#1A1A1A]">Faculty Registration</h1>
                    <p className="text-xs text-[#525252] mt-1">
                      Create your official faculty account. A 6-character Email Verification Code will be dispatched to activate your profile.
                    </p>
                  </div>

                  {/* Role Notice */}
                  <div className="mb-4 p-2.5 bg-[#F9F9F8] border border-[#E5E5E5] rounded-xs flex items-center justify-between text-xs">
                    <span className="text-[#525252]">Account Role:</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-gbu-maroon bg-rose-50 px-2 py-0.5 rounded-xs border border-rose-200">
                      <CheckCircle2 className="w-3 h-3" /> FACULTY
                    </span>
                  </div>

                  <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <Input
                        label="Full Name *"
                        placeholder="e.g. Dr. Ramesh Kumar"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                      />

                      <Input
                        label="Faculty ID / Employee ID *"
                        placeholder="e.g. GBU-FAC-201"
                        value={regFacultyId}
                        onChange={(e) => setRegFacultyId(e.target.value.toUpperCase())}
                        required
                      />
                    </div>

                    <Input
                      label="Official Email Address *"
                      type="email"
                      placeholder="e.g. ramesh.kumar@gbu.ac.in"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      required
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-semibold text-[#1A1A1A] mb-1">
                          Department *
                        </label>
                        <select
                          value={department}
                          onChange={(e) => setDepartment(e.target.value)}
                          className="w-full text-xs bg-white border border-[#D4D4D4] rounded-xs px-2.5 py-2 text-[#1A1A1A] focus-ring"
                        >
                          <option value="School of Information and Communication Technology (ICT)">
                            School of ICT (Information & Communication Tech)
                          </option>
                          <option value="Department of Computer Science & Engineering">
                            Computer Science & Engineering
                          </option>
                          <option value="Department of Artificial Intelligence & Data Science">
                            Artificial Intelligence & Data Science
                          </option>
                          <option value="Department of Cyber Security">
                            Cyber Security
                          </option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#1A1A1A] mb-1">
                          Designation *
                        </label>
                        <select
                          value={designation}
                          onChange={(e) => setDesignation(e.target.value)}
                          className="w-full text-xs bg-white border border-[#D4D4D4] rounded-xs px-2.5 py-2 text-[#1A1A1A] focus-ring"
                        >
                          <option value="Assistant Professor">Assistant Professor</option>
                          <option value="Associate Professor">Associate Professor</option>
                          <option value="Professor">Professor</option>
                          <option value="Visiting Faculty">Visiting Faculty</option>
                          <option value="Guest Faculty">Guest Faculty</option>
                        </select>
                      </div>
                    </div>

                    <Input
                      label="Phone Number (Optional)"
                      placeholder="e.g. +91-9876543210"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <Input
                        label="Password (min 8 chars) *"
                        type="password"
                        placeholder="Create strong password"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        autoComplete="new-password"
                        required
                      />

                      <Input
                        label="Confirm Password *"
                        type="password"
                        placeholder="Re-enter password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        autoComplete="new-password"
                        required
                      />
                    </div>

                    <Button
                      type="submit"
                      variant="primary"
                      className="w-full mt-3"
                      isLoading={isLoading}
                      disabled={isLoading || !name || !regFacultyId || !regEmail || !regPassword || !confirmPassword}
                    >
                      Register & Verify Email
                    </Button>
                  </form>

                  <div className="mt-6 pt-5 border-t border-[#E5E5E5] flex items-center justify-between text-xs">
                    <span className="text-[#525252]">Already have an account?</span>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('SIGN_IN');
                        setErrorMessage(null);
                      }}
                      className="font-semibold text-gbu-maroon hover:underline focus-ring rounded-xs"
                    >
                      &larr; Sign In
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-8 pt-5 border-t border-[#E5E5E5] text-xs text-[#737373] space-y-1.5">
                <p className="flex items-center gap-1.5 font-medium text-[#525252]">
                  <Shield className="w-3.5 h-3.5 text-gbu-maroon" /> Institutional Security
                </p>
                <p>
                  Access is strictly restricted to authorized faculty members of Gautam Buddha University. Super Admin accounts are provisioned exclusively through administrative identity systems.
                </p>
              </div>
            </div>
          ) : (
            /* ================= EMAIL VERIFICATION STEP ================= */
            <div>
              <div className="mb-5">
                <h2 className="text-xl font-editorial font-bold text-[#1A1A1A]">
                  {mode === 'REGISTER' ? 'Activate Faculty Account' : 'Verify Email'}
                </h2>
                <p className="text-xs text-[#525252] mt-1">
                  Enter the 6-character Email Verification Code sent to activate your portal session.
                </p>
              </div>

              <VerificationCodeInput
                onComplete={handleCodeComplete}
                onResend={handleResend}
                isLoading={isLoading}
                error={errorMessage}
                maskedEmail={maskedEmail}
                devCode={devCode}
              />

              <div className="mt-6 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setStep('CREDENTIALS');
                    setErrorMessage(null);
                  }}
                  className="text-xs text-[#737373] hover:text-[#1A1A1A] underline"
                >
                  &larr; Re-enter credentials
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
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
