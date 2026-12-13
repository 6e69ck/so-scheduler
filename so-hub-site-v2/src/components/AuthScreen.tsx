import { useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';

export function AuthScreen({
  notice,
  onLogin,
  onRegister,
}: {
  notice?: string;
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (input: {
    email: string;
    password: string;
    username: string;
    fullName: string;
    gender: string;
    birthdate: string;
  }) => Promise<void>;
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState('');
  const [birthdate, setBirthdate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await onLogin(email.trim(), password);
      } else {
        await onRegister({
          email: email.trim(),
          password,
          username: username.trim().toLowerCase(),
          fullName: fullName.trim(),
          gender,
          birthdate,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <div className="rounded-lg border border-[#313244] bg-[#181825] p-6 shadow-xl">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#cba6f7] font-bold text-[#11111b]">S</div>
          <div>
            <h2 className="text-lg font-semibold text-[#cdd6f4]">
              {mode === 'login' ? 'Sign in to Team Hub' : 'Create member account'}
            </h2>
            <p className="text-xs text-[#a6adc8]">Soaring Eagles · Lion & Dragon Dance</p>
          </div>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-2 rounded-md bg-[#1e1e2e] p-1">
          <button
            type="button"
            onClick={() => { setMode('login'); setError(''); }}
            className={`rounded py-2 text-xs font-semibold transition ${mode === 'login' ? 'bg-[#313244] text-[#cba6f7]' : 'text-[#a6adc8]'}`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setError(''); }}
            className={`rounded py-2 text-xs font-semibold transition ${mode === 'register' ? 'bg-[#313244] text-[#cba6f7]' : 'text-[#a6adc8]'}`}
          >
            Register
          </button>
        </div>

        {(notice || error) && (
          <div role="alert" className="mb-4 rounded-md border border-[#f38ba8]/40 bg-[#f38ba8]/10 px-3 py-2.5 text-xs text-[#f38ba8]">
            {error || notice}
          </div>
        )}

        <form onSubmit={(e) => { void handleSubmit(e); }} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs text-[#a6adc8]">Email</label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-md border border-[#313244] bg-[#1e1e2e] px-3 py-2.5 text-sm text-[#cdd6f4] outline-none focus:border-[#cba6f7]"
            />
          </div>

          {mode === 'register' && (
            <>
              <div>
                <label className="mb-1 block text-xs text-[#a6adc8]">Username (letters, numbers, _)</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={24}
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  className="w-full rounded-md border border-[#313244] bg-[#1e1e2e] px-3 py-2.5 text-sm text-[#cdd6f4] outline-none focus:border-[#cba6f7]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#a6adc8]">Full name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-md border border-[#313244] bg-[#1e1e2e] px-3 py-2.5 text-sm text-[#cdd6f4] outline-none focus:border-[#cba6f7]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-[#a6adc8]">Gender</label>
                  <select
                    required
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="w-full rounded-md border border-[#313244] bg-[#1e1e2e] px-3 py-2.5 text-sm text-[#cdd6f4] outline-none focus:border-[#cba6f7]"
                  >
                    <option value="">Select…</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#a6adc8]">Date of birth</label>
                  <input
                    type="date"
                    required
                    value={birthdate}
                    onChange={(e) => setBirthdate(e.target.value)}
                    className="w-full rounded-md border border-[#313244] bg-[#1e1e2e] px-3 py-2.5 text-sm text-[#cdd6f4] outline-none focus:border-[#cba6f7]"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs text-[#a6adc8]">Password</label>
            <input
              type="password"
              required
              minLength={6}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-md border border-[#313244] bg-[#1e1e2e] px-3 py-2.5 text-sm text-[#cdd6f4] outline-none focus:border-[#cba6f7]"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-md bg-[#cba6f7] py-2.5 text-sm font-bold text-[#11111b] transition hover:opacity-90 disabled:opacity-50"
          >
            {busy ? <Loader2 size={16} className="animate-spin" /> : null}
            {mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>
      </div>
    </div>
  );
}
