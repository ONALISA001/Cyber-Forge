import React, { useState } from 'react';
import { Shield, ChevronRight, Lock, BookOpen, Award, Terminal, LogIn, LogOut, ShieldAlert } from 'lucide-react';

interface LandingPageProps {
  isLoggedIn: boolean;
  userName: string;
  onGetStarted: () => void;
  onLogin: () => void;
  onLogout: () => void;
  /** Opens the Stay Safe guide, which works without an account. */
  onStaySafe: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ isLoggedIn, userName, onGetStarted, onLogin, onLogout, onStaySafe }) => {

  return (
    <div data-theme="dark" className="min-h-screen bg-base-100 overflow-y-auto">
      {/* Hero */}
      <div className="text-center py-20 px-6">
        <div className="flex justify-center mb-6">
          <div className="p-4 rounded-full bg-success/10">
            <Shield size={52} className="text-success cyber-glow" />
          </div>
        </div>
        <h1 className="text-5xl font-bold text-base-content mb-4">
          <span className="font-mono cyber-glow text-success">CYBER</span>{' '}
          <span className="font-mono">FORGE</span>
        </h1>
        <p className="text-lg text-base-content/60 max-w-xl mx-auto mb-8">
          Your structured path from complete beginner to job-ready cybersecurity professional.
          Theory. Labs. Certs. Career guidance. All in one place.
        </p>

        {/* Auth CTA */}
        <div className="flex flex-col sm:flex-row gap-3 justify-center items-center max-w-md mx-auto mb-4">
          {isLoggedIn ? (
            <>
              <button className="btn btn-success gap-2 whitespace-nowrap" onClick={onGetStarted}>
                Continue as {userName} <ChevronRight size={18} />
              </button>
              <button className="btn btn-ghost gap-2 whitespace-nowrap" onClick={onLogout}>
                <LogOut size={16} /> Log out
              </button>
            </>
          ) : (
            <>
              <button className="btn btn-success gap-2 whitespace-nowrap" onClick={onGetStarted}>
                Start Your Journey <ChevronRight size={18} />
              </button>
              <button className="btn btn-outline btn-success gap-2 whitespace-nowrap" onClick={onLogin}>
                <LogIn size={16} /> Log in
              </button>
            </>
          )}
        </div>
        <p className="text-sm text-base-content/40">100% Free — No credit card required</p>

        {/* Stay Safe: open to everyone */}
        <div className="mt-10 max-w-xl mx-auto p-4 rounded-xl border border-warning/30 bg-warning/5 flex flex-col sm:flex-row items-center gap-4 text-left">
          <ShieldAlert size={28} className="text-warning shrink-0" />
          <div className="flex-1">
            <p className="font-semibold text-base-content">Not here to study? Stay safe on your phone</p>
            <p className="text-sm text-base-content/60">
              A free guide to M-Pesa scams, fake messages and stolen phones, with a practice phone to test yourself.
              No account needed.
            </p>
          </div>
          <button className="btn btn-warning btn-sm gap-1 whitespace-nowrap" onClick={onStaySafe}>
            Open the guide <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* Tiers */}
      <div className="px-6 pb-14">
        <h2 className="text-2xl font-bold text-center mb-8 text-base-content">Three Tiers to Mastery</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-4xl mx-auto">
          {[
            { tier: 'Beginner', color: 'text-info', bg: 'bg-info/10', desc: 'Foundations — networking, OS basics, Security+', icon: <BookOpen size={24} /> },
            { tier: 'Intermediate', color: 'text-warning', bg: 'bg-warning/10', desc: 'SOC skills — SIEM, IR, threat intel, scripting', icon: <Terminal size={24} /> },
            { tier: 'Advanced', color: 'text-error', bg: 'bg-error/10', desc: 'Specialization — pentesting, forensics, GRC', icon: <Award size={24} /> },
          ].map(t => (
            <div key={t.tier} className={`card ${t.bg} tier-card border border-base-300`}>
              <div className="card-body items-center text-center">
                <div className={t.color}>{t.icon}</div>
                <h3 className={`card-title ${t.color}`}>{t.tier}</h3>
                <p className="text-base-content/60 text-sm">{t.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Features */}
      <div className="bg-base-200 px-6 py-14">
        <h2 className="text-2xl font-bold text-center mb-8 text-base-content">Everything You Need</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl mx-auto">
          {[
            { icon: <Terminal size={20} />, title: 'Interactive Labs', desc: 'Hands-on exercises with in-browser terminals and real-world scenarios' },
            { icon: <Award size={20} />, title: 'Certification Roadmap', desc: 'Mapped certs from Google CC to OSCP with cost, prereqs, and study guides' },
            { icon: <Lock size={20} />, title: 'Structured Progression', desc: 'Prerequisite-gated courses ensuring you build skills in the right order' },
            { icon: <Shield size={20} />, title: 'Career Toolkit', desc: 'LinkedIn, GitHub, resume, and interview guides tailored to cybersecurity' },
          ].map(f => (
            <div key={f.title} className="flex gap-3">
              <div className="text-success mt-1 flex-shrink-0">{f.icon}</div>
              <div>
                <h4 className="font-semibold text-base-content">{f.title}</h4>
                <p className="text-sm text-base-content/60">{f.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Testimonial */}
      <div className="px-6 py-14 text-center">
        <p className="text-base-content/50 italic text-sm max-w-md mx-auto">
          "Cyber Forge gave me the structure I needed. I went from zero to SOC Analyst in 8 months."
        </p>
        <p className="text-base-content/30 text-xs mt-2">— Community member</p>
      </div>
    </div>
  );
};
