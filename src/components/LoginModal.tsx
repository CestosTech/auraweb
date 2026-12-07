import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { GoogleAuthProvider, RecaptchaVerifier, signInWithPhoneNumber, signInWithPopup, ConfirmationResult } from 'firebase/auth';
import { auth } from '../firebase/config';
import { useAuth } from '../context/AuthContext';

interface LoginModalProps {
  isOpen: boolean; onClose: () => void; initialMode?: 'login' | 'register';
  restaurants: unknown[]; drivers?: unknown[]; supermarkets?: unknown[];
  onOpenRestaurantPortal: (restaurantId: string) => void;
  onOpenDriverPortal?: (driverId?: string) => void; onOpenAdminPortal?: () => void;
  onOpenRestaurantOnboarding?: () => void; onOpenDriverJoin?: () => void;
  onOpenSupermarketPortal?: (supermarketId: string) => void; onOpenSupermarketOnboarding?: () => void;
}
const localLiberianInput = (raw: string) => {
  let value = raw.replace(/[\s().-]/g, '');
  if (value.startsWith('+231')) {
    value = value.slice(4);
  } else if (value.startsWith('00231')) {
    value = value.slice(5);
  } else if (/^2310?[1-9]\d{8}$/.test(value)) {
    value = value.slice(3);
  }
  return value.replace(/^0(?=[1-9])/, '');
};
export const LoginModal: React.FC<LoginModalProps> = ({ isOpen, onClose }) => {
  const { setUserDirectly } = useAuth();
  const [phoneMode, setPhoneMode] = useState(false);
  const [phone, setPhone] = useState('');
  const [requestedPhone, setRequestedPhone] = useState('');
  const [code, setCode] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const verifier = useRef<RecaptchaVerifier | null>(null);
  const container = useRef<HTMLDivElement>(null);
  // Each sign-in attempt gets a number. Google's popup or the reCAPTCHA can
  // leave a sign-in call waiting forever (popup closed or blocked, check
  // expired); cancelling moves to a new number so the dialog never stays
  // stuck, and a late answer from the old attempt is ignored.
  const attempt = useRef(0);
  const stopWaiting = (message = '') => {
    attempt.current += 1;
    verifier.current?.clear(); verifier.current = null;
    if (container.current) container.current.innerHTML = '';
    setBusy(false); setError(message);
  };
  const close = () => { stopWaiting(); onClose(); };
  useEffect(() => {
    if (!isOpen) { attempt.current += 1; verifier.current?.clear(); verifier.current = null; setBusy(false); setConfirmation(null); setRequestedPhone(''); setCode(''); setError(''); return; }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, onClose]);
  // When the person comes back from Google's window and nothing happened (the
  // window was closed or blocked), give the buttons back after a moment.
  useEffect(() => {
    if (!busy || phoneMode) return;
    const mine = attempt.current;
    let timer = 0;
    const back = () => { window.clearTimeout(timer); timer = window.setTimeout(() => { if (attempt.current === mine) stopWaiting('Google sign-in did not finish. Try again.'); }, 4000); };
    window.addEventListener('focus', back);
    return () => { window.removeEventListener('focus', back); window.clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, phoneMode]);
  if (!isOpen) return null;
  const finish = () => { setUserDirectly({} as any); onClose(); };
  const failure = (value: unknown) => {
    const code = (value as { code?: string })?.code;
    const messages: Record<string, string> = {
      'auth/unauthorized-domain': 'This domain needs authorization in Firebase Authentication.',
      'auth/captcha-check-failed': 'Phone verification was blocked. Check the reCAPTCHA and try again.',
      'auth/invalid-app-credential': 'Phone verification could not validate this website. Check Firebase authorized domains and web API key restrictions.',
      'auth/missing-app-credential': 'Phone verification could not start. Refresh the page and try again.',
      'auth/operation-not-allowed': 'This sign-in method is not enabled in Firebase.',
      'auth/popup-closed-by-user': 'Google sign-in was closed. Try again when ready.',
      'auth/invalid-verification-code': 'The SMS code is incorrect.',
      'auth/code-expired': 'The code expired. Request a new code.',
      'auth/too-many-requests': 'Too many attempts. Please wait and try again.',
      'auth/quota-exceeded': 'The SMS sending limit has been reached. Try again later or use a Firebase test number.',
      'auth/billing-not-enabled': 'Phone SMS is not enabled for this Firebase project. Contact support or use another sign-in method.',
      'auth/invalid-phone-number': 'Enter a valid Liberian phone number.',
    };
    setError(code && messages[code] || 'Sign-in could not be completed. Please try again.');
  };
  const google = async () => {
    if (busy) return; setPhoneMode(false); setBusy(true); setError('');
    const mine = ++attempt.current;
    try { await signInWithPopup(auth, new GoogleAuthProvider()); if (attempt.current === mine) finish(); }
    catch (value) { if (attempt.current === mine) failure(value); }
    finally { if (attempt.current === mine) setBusy(false); }
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); if (busy) return; setBusy(true); setError('');
    const mine = ++attempt.current;
    try {
      if (confirmation) {
        if (!/^\d{6}$/.test(code.trim())) { setError('Enter the six-digit SMS code.'); return; }
        await confirmation.confirm(code.trim()); if (attempt.current === mine) finish();
      } else {
        if (!/^[1-9]\d{8}$/.test(phone)) {
          setError('Enter nine digits after +231, for example 770 400 338.');
          return;
        }
        const liberianPhone = `+231${phone}`;
        if (!container.current) throw new Error('Verification control unavailable');
        verifier.current?.clear();
        verifier.current = new RecaptchaVerifier(auth, container.current, {
          size: 'normal',
          'expired-callback': () => { if (attempt.current === mine) stopWaiting('The security check expired. Try again.'); },
        });
        const result = await signInWithPhoneNumber(auth, liberianPhone, verifier.current);
        if (attempt.current !== mine) return;
        setRequestedPhone(liberianPhone);
        setConfirmation(result);
      }
    } catch (value) {
      if (attempt.current !== mine) return;
      failure(value); verifier.current?.clear(); verifier.current = null;
    }
    finally { if (attempt.current === mine) setBusy(false); }
  };
  return <div
    className="a-backdrop"
    style={{ zIndex: 500 }}
    role="dialog"
    aria-modal="true"
    aria-label="Sign in to Aura"
    onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}
  >
    <form onSubmit={submit} className="a-dialog a-login-dialog">
      <header>
        <h2>Sign in to Aura</h2>
        <button type="button" className="a-icon" onClick={close} aria-label="Close">
          <X size={20} />
        </button>
      </header>
      <div className="a-dialog-body a-stack">
        <button type="button" disabled={busy} onClick={google} className="a-button secondary" style={{ width: '100%' }}>Continue with Google</button>
        <button type="button" disabled={busy || !!confirmation} onClick={() => setPhoneMode(!phoneMode)} className="a-button secondary" style={{ width: '100%' }}>Continue with phone</button>
        {phoneMode && <>
          <label className="a-field">
            <span>Phone number</span>
            <div className="a-login-phone">
              <span>+231</span>
              <input required type="tel" autoComplete="tel-national" inputMode="tel" placeholder="770 400 338" disabled={busy || !!confirmation} value={phone} onChange={e => { setPhone(localLiberianInput(e.target.value)); setError(''); }} />
            </div>
          </label>
          {confirmation && <>
            <p role="status" className="a-login-status">Verification code requested for <strong>{requestedPhone}</strong>. Check your SMS messages.</p>
            <label className="a-field">
              <span>6-digit SMS code</span>
              <input required autoComplete="one-time-code" inputMode="numeric" value={code} disabled={busy} onChange={e => setCode(e.target.value)} />
            </label>
          </>}
          <button disabled={busy} className="a-button" style={{ width: '100%' }}>{busy ? 'Please wait…' : confirmation ? 'Verify code' : 'Send SMS code'}</button>
          {confirmation && <button type="button" disabled={busy} onClick={() => { setConfirmation(null); setRequestedPhone(''); setCode(''); }} className="a-button secondary" style={{ width: '100%' }}>Use a different number</button>}
        </>}
        {busy && <button type="button" onClick={() => stopWaiting()} className="a-button secondary" style={{ width: '100%' }}>Cancel</button>}
        <p className="a-login-legal">Read our <a href="/terms" target="_blank" rel="noopener noreferrer">Terms &amp; Conditions</a> and <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a>.</p>
        <div ref={container} />
        {error && <div role="alert" className="a-error" style={{ margin: 0 }}>{error}</div>}
      </div>
    </form>
  </div>;
};
