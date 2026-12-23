import React, { useEffect, useRef, useState } from 'react';
import { Info, Users, X } from 'lucide-react';
import { useClassContext } from '../context/ClassContext';
import ksuLogo from '../assets/ksu-logo.png';

const APP_VERSION = 'v1.0.0';

const SYSTEM_DESCRIPTION =
  'An IoT-based smart classroom management platform that centralizes RFID-controlled door lock access, class scheduling, and real-time session monitoring using ESP32 devices.';

const PROJECT_STUDENTS = [
  'ARIANNE FAITH BALITAYO MENRIJE',
  'JOHN DAVID DELACRUZ DUMAGUING',
  'GARIBERT DACPANO COLES II',
  'ARLHENE BOLNOSEN TRINIDAD',
  'KARYLLE CHARMIE RIVERA CEYNAS',
];

export const LoginPage: React.FC = () => {
  const { login } = useClassContext();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [infoOpen, setInfoOpen] = useState(false);
  const infoRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!infoOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInfoOpen(false);
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (infoRef.current && !infoRef.current.contains(e.target as Node)) {
        setInfoOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [infoOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await login(username, password);
    if (!ok) {
      setError('Invalid username or password.');
    } else {
      setError('');
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1220] flex flex-col items-center justify-center p-4">
      <div className="relative w-full max-w-[420px] rounded-2xl bg-[#111B2E] border border-[#1E2D47] px-8 py-9 shadow-2xl">
        {/* Floating Info Trigger & Popover */}
        <div ref={infoRef} className="absolute top-4 right-4 z-40">
          <button
            type="button"
            onClick={() => setInfoOpen((prev) => !prev)}
            title="Thesis Information"
            aria-label="Show thesis researchers"
            aria-expanded={infoOpen}
            className={`p-2 rounded-lg border transition-colors cursor-pointer ${infoOpen
                ? 'text-white bg-blue-600/25 border-blue-500/40'
                : 'text-slate-400 hover:text-white hover:bg-[#1A253A] border-transparent hover:border-[#2B3B58]'
              }`}
          >
            <Info className="w-4 h-4" />
          </button>

          {infoOpen && (
            <div className="absolute right-0 top-11 lg:right-auto lg:left-[calc(100%+28px)] lg:-top-4 w-[min(360px,calc(100vw-2rem))] rounded-2xl bg-[#111B2E]/95 backdrop-blur-md border border-[#2B3B58] shadow-[0_20px_50px_rgba(0,0,0,0.55)] overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#1E2D47]">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center">
                    <Users className="w-3.5 h-3.5 text-blue-400" />
                  </div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xs font-bold tracking-wide text-white uppercase">
                      Thesis Information
                    </h2>
                    <span className="px-1.5 py-0.5 rounded bg-blue-600/20 border border-blue-500/30 font-mono text-[10px] font-semibold text-blue-300">
                      {APP_VERSION}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInfoOpen(false)}
                  aria-label="Close floating info"
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#1A253A] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-5 py-4 space-y-3.5">
                <div className="rounded-xl bg-blue-600/10 border border-blue-500/25 px-3.5 py-2.5">
                  <div className="text-[10px] font-semibold tracking-wider uppercase text-blue-400 mb-1">
                    About the System
                  </div>
                  <p className="text-xs leading-relaxed text-slate-200">
                    {SYSTEM_DESCRIPTION}
                  </p>
                </div>

                <div>
                  <div className="text-[10px] font-semibold tracking-wider uppercase text-slate-400 mb-2">
                    Researchers / Developers
                  </div>
                  <ul className="space-y-2">
                    {PROJECT_STUDENTS.map((name, idx) => (
                      <li
                        key={name}
                        className="flex items-center gap-2.5 rounded-lg bg-[#1A253A]/85 border border-[#2B3B58]/70 px-3 py-2"
                      >
                        <span className="w-5 h-5 rounded-full bg-[#2563EB]/20 border border-blue-500/30 text-blue-400 font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="text-xs font-semibold tracking-wide text-slate-100">
                          {name}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-2 border-t border-[#1E2D47] flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>C.L.A.S.S. System Build</span>
                  <span className="text-slate-300 font-semibold">{APP_VERSION}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Logo Badge */}
        <div className="flex flex-col items-center text-center mb-7">
          <img
            src={ksuLogo}
            alt="Kalinga State University Logo"
            className="w-24 h-24 object-contain mb-3 drop-shadow-lg"
          />
          <h1 className="text-2xl font-bold tracking-wider text-white">C.L.A.S.S</h1>
          <p className="text-xs text-slate-300 mt-1.5 leading-relaxed max-w-xs">
            Centralized Lock and Access Scheduling System for Smart Classroom Management
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] font-semibold tracking-wider text-slate-400 uppercase mb-1.5">
              Username <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter username"
              className="w-full rounded-lg bg-[#1A253A] border border-[#2B3B58] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
              autoComplete="username"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold tracking-wider text-slate-400 uppercase mb-1.5">
              Password <span className="text-rose-400">*</span>
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full rounded-lg bg-[#1A253A] border border-[#2B3B58] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
              autoComplete="current-password"
            />
          </div>

          {error && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="w-full mt-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] active:bg-[#1E40AF] text-white font-semibold text-sm tracking-wider py-2.5 transition-colors shadow-md shadow-blue-600/20 cursor-pointer"
          >
            LOGIN
          </button>
        </form>
      </div>
    </div>
  );
};
