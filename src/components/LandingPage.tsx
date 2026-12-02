"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Globe2,
  Layers3,
  Orbit,
  ScanSearch,
  Sparkles,
} from "lucide-react";

const HERO_VIDEO =
  "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260405_074625_a81f018a-956b-43fb-9aee-4d1508e30e6a.mp4";
const STORY_VIDEO =
  "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260402_054547_9875cfc5-155a-4229-8ec8-b7ba7125cbf8.mp4";
const METHOD_VIDEO =
  "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260307_083826_e938b29f-a43a-41ec-a153-3d4730578ab8.mp4";
const RESEARCH_VIDEO =
  "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260314_131748_f2ca2a28-fed7-44c8-b9a9-bd9acdd5ec31.mp4";
const EXECUTION_VIDEO =
  "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260324_151826_c7218672-6e92-402c-9e45-f1e0f454bdc4.mp4";

function Reveal({
  children,
  className,
  delay = 0,
  y = 32,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: reduceMotion ? 0 : 0.78, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

function AmbientVideo({ src, className = "", eager = false }: { src: string; className?: string; eager?: boolean }) {
  return (
    <video
      className={"ambient-video " + className}
      src={src}
      autoPlay
      muted
      loop
      playsInline
      preload={eager ? "auto" : "metadata"}
      tabIndex={-1}
      aria-hidden="true"
    />
  );
}

export default function LandingPage() {
  const heroVideoRef = useRef<HTMLVideoElement>(null);
  const fadeFrameRef = useRef<number | null>(null);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const videoStartedRef = useRef(false);
  const fadingOutRef = useRef(false);
  const reduceMotion = useReducedMotion();
  const [menuOpen, setMenuOpen] = useState(false);

  const fadeHeroTo = useCallback((target: number) => {
    const video = heroVideoRef.current;
    if (!video) return;

    if (fadeFrameRef.current !== null) cancelAnimationFrame(fadeFrameRef.current);
    const from = Number.parseFloat(video.style.opacity || "0");
    const start = performance.now();
    const duration = 500;

    const tick = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      video.style.opacity = String(from + (target - from) * progress);
      if (progress < 1) fadeFrameRef.current = requestAnimationFrame(tick);
      else fadeFrameRef.current = null;
    };

    fadeFrameRef.current = requestAnimationFrame(tick);
  }, []);

  const startHeroVideo = useCallback(() => {
    const video = heroVideoRef.current;
    if (!video || videoStartedRef.current || reduceMotion) return;
    videoStartedRef.current = true;
    void video.play().then(() => fadeHeroTo(1)).catch(() => {
      video.style.opacity = "0";
    });
  }, [fadeHeroTo, reduceMotion]);

  const handleHeroTimeUpdate = useCallback(() => {
    const video = heroVideoRef.current;
    if (
      !video ||
      video.duration === 0 ||
      video.duration - video.currentTime > 0.55 ||
      fadingOutRef.current ||
      reduceMotion
    ) {
      return;
    }
    fadingOutRef.current = true;
    fadeHeroTo(0);
  }, [fadeHeroTo, reduceMotion]);

  const restartHeroVideo = useCallback(() => {
    const video = heroVideoRef.current;
    if (!video || reduceMotion) return;
    video.style.opacity = "0";
    restartTimerRef.current = setTimeout(() => {
      if (!heroVideoRef.current) return;
      heroVideoRef.current.currentTime = 0;
      fadingOutRef.current = false;
      void heroVideoRef.current.play().then(() => fadeHeroTo(1)).catch(() => undefined);
    }, 100);
  }, [fadeHeroTo, reduceMotion]);

  const closeMenu = () => setMenuOpen(false);

  return (
    <main className="landing-page">
      <section className="landing-hero" id="top">
        <div className="hero-film" aria-hidden="true">
          <video
            ref={heroVideoRef}
            className="hero-film-video"
            src={HERO_VIDEO}
            muted
            autoPlay={!reduceMotion}
            playsInline
            preload="auto"
            onCanPlay={startHeroVideo}
            onTimeUpdate={handleHeroTimeUpdate}
            onEnded={restartHeroVideo}
            tabIndex={-1}
            aria-hidden="true"
          />
          <div className="hero-film-shade" />
          <div className="hero-grain" />
        </div>

        <header className="landing-nav-wrap">
          <nav className="landing-nav liquid-glass" aria-label="Main navigation">
            <Link className="landing-brand" href="/" onClick={closeMenu} aria-label="Population Lab home">
              <span className="landing-brand-mark"><Orbit size={20} strokeWidth={1.7} /></span>
              <span>POPULATION <b>LAB</b></span>
            </Link>

            <button
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Close navigation" : "Open navigation"}
              className="landing-menu-toggle"
              onClick={() => setMenuOpen((open) => !open)}
              type="button"
            >
              <span />
              <span />
            </button>

            <div className={menuOpen ? "landing-nav-links open" : "landing-nav-links"}>
              <a href="#approach" onClick={closeMenu}>Approach</a>
              <a href="#method" onClick={closeMenu}>Method</a>
              <a href="#features" onClick={closeMenu}>What you can test</a>
              <Link className="nav-mobile-cta" href="/dashboard" onClick={closeMenu}>Open dashboard</Link>
            </div>

            <Link className="landing-nav-cta liquid-glass" href="/dashboard">
              <span>Open dashboard</span><ArrowUpRight size={15} />
            </Link>
          </nav>
        </header>

        <div className="landing-hero-content">
          <motion.div
            className="hero-kicker liquid-glass"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.15 }}
          >
            <span className="hero-kicker-dot" />
            A SMALL LAB FOR BIG MARKET QUESTIONS
          </motion.div>
          <motion.h1
            initial={reduceMotion ? false : { opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            Test a decision<br />
            <em>before it ships.</em>
          </motion.h1>
          <motion.p
            className="landing-hero-copy"
            initial={reduceMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.42 }}
          >
            Explore how a synthetic audience might respond to a product and its price—
            then inspect the assumptions behind every estimate.
          </motion.p>
          <motion.div
            className="hero-actions"
            initial={reduceMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.58 }}
          >
            <motion.div whileHover={{ scale: 1.035 }} whileTap={{ scale: 0.98 }}>
              <Link className="hero-primary" href="/dashboard">
                Run a market study <ArrowRight size={17} />
              </Link>
            </motion.div>
            <a className="hero-secondary" href="#approach">
              Explore the approach <ArrowDown size={14} />
            </a>
          </motion.div>
          <motion.div
            className="hero-proof-row"
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.85 }}
          >
            <span><Layers3 size={14} /> N=10 / 100 / 1,000</span>
            <i />
            <span><Sparkles size={14} /> DeepSeek estimates + seeded simulation</span>
          </motion.div>
        </div>

        <div className="hero-bottomline">
          <span>SYNTHETIC PEOPLE · EXPLICIT ASSUMPTIONS</span>
          <a href="#approach" aria-label="Scroll to the approach"><ArrowDown size={17} /></a>
          <span>NOT A CUSTOMER SURVEY</span>
        </div>
      </section>

      <section className="landing-about" id="approach">
        <div className="landing-section-glow" />
        <div className="landing-content-width about-layout">
          <Reveal className="about-label">
            <span className="landing-overline">01 / THE IDEA</span>
            <span className="about-label-mark"><Orbit size={19} /></span>
          </Reveal>
          <Reveal className="about-statement" delay={0.08} y={40}>
            <h2>
              Explore a market question with a synthetic population
              <em>before the real-world decision.</em>
            </h2>
          </Reveal>
          <Reveal className="about-detail" delay={0.18}>
            <p>
              Population Lab turns a product question into a controlled experiment. Compare a few
              launch scenarios, review audience segments, and see what changes as the panel grows.
            </p>
            <Link className="text-link" href="/dashboard">See the sample study <ArrowUpRight size={15} /></Link>
          </Reveal>
          <Reveal className="about-index" delay={0.25}>
            <span>10</span><span>100</span><span>1,000</span>
            <p>synthetic profiles in the scale comparison</p>
          </Reveal>
        </div>
      </section>

      <section className="landing-feature-film" aria-label="What the simulator does">
        <Reveal className="feature-film-frame" y={56}>
          <AmbientVideo src={STORY_VIDEO} />
          <div className="feature-film-overlay" />
          <div className="feature-film-caption">
            <div className="glass-note liquid-glass">
              <span className="landing-overline">THE EXPERIMENT</span>
              <h2>One question.<br /><em>Several possible markets.</em></h2>
              <p>
                Compare ₹299, ₹499 and ₹799 for a sample subscription. DeepSeek estimates
                segment-level response; the local simulator turns those estimates into seeded
                synthetic draws.
              </p>
            </div>
            <Link className="glass-cta liquid-glass" href="/dashboard">
              Explore the dashboard <ArrowUpRight size={16} />
            </Link>
          </div>
          <div className="feature-film-index"><span>FIELD NOTE</span><span>001 — PRICE RESPONSE</span></div>
        </Reveal>
      </section>

      <section className="landing-method" id="method">
        <div className="landing-content-width">
          <Reveal className="method-heading">
            <span className="landing-overline">02 / THE METHOD</span>
            <h2>Model the question.<br /><em>Keep the assumptions visible.</em></h2>
          </Reveal>
          <div className="method-grid">
            <Reveal className="method-film" y={44}>
              <AmbientVideo src={METHOD_VIDEO} />
              <div className="method-film-shade" />
              <div className="method-film-tag"><ScanSearch size={15} /> FROM QUESTION TO SCENARIO</div>
              <div className="method-film-number">01—03</div>
            </Reveal>
            <div className="method-copy-stack">
              <Reveal className="method-copy-block" delay={0.08} y={28}>
                <span className="landing-overline">01 / ESTIMATE</span>
                <h3>A model suggests segment-level response.</h3>
                <p>
                  A DeepSeek call estimates purchase likelihoods for each audience segment at each
                  selected price. The dashboard shows the model and its short rationale.
                </p>
              </Reveal>
              <Reveal className="method-copy-block" delay={0.16} y={28}>
                <span className="landing-overline">02 / SIMULATE</span>
                <h3>A seeded panel makes the comparison repeatable.</h3>
                <p>
                  The app generates fictional profiles and samples responses at N=10, 100 and 1,000.
                  A larger panel can reduce draw noise; it cannot validate the model’s assumptions.
                </p>
              </Reveal>
              <Reveal className="method-readout liquid-glass" delay={0.22}>
                <span className="readout-dot" />
                <span>NO REAL RESPONDENTS</span>
                <span className="readout-separator">/</span>
                <span>NO PREDICTIVE CLAIM</span>
              </Reveal>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-services" id="features">
        <div className="landing-content-width">
          <Reveal className="services-heading">
            <div>
              <span className="landing-overline">03 / WHAT YOU CAN TEST</span>
              <h2>Make the assumptions<br /><em>part of the conversation.</em></h2>
            </div>
            <span className="services-aside">A focused prototype<br />for market exploration</span>
          </Reveal>

          <div className="service-grid">
            <Reveal className="service-card liquid-glass" delay={0.05} y={46}>
              <div className="service-card-film">
                <AmbientVideo src={RESEARCH_VIDEO} />
                <div className="service-film-shade" />
                <span className="service-index">01 / SCENARIOS</span>
                <BarChart3 size={21} className="service-icon" />
              </div>
              <div className="service-card-copy">
                <span className="landing-overline">COMPARE THE OPTIONS</span>
                <h3>Test a price before choosing one.</h3>
                <p>
                  Put a small set of prices side by side and inspect the adoption estimate and
                  revenue index under the same audience assumptions.
                </p>
                <Link href="/dashboard" className="service-card-link">Open the sample experiment <ArrowUpRight size={15} /></Link>
              </div>
            </Reveal>

            <Reveal className="service-card liquid-glass" delay={0.2} y={46}>
              <div className="service-card-film">
                <AmbientVideo src={EXECUTION_VIDEO} />
                <div className="service-film-shade" />
                <span className="service-index">02 / AUDIENCE</span>
                <Globe2 size={21} className="service-icon" />
              </div>
              <div className="service-card-copy">
                <span className="landing-overline">LOOK INSIDE THE PANEL</span>
                <h3>See how segments shape the result.</h3>
                <p>
                  Review value-seeking, mainstream and premium segments, then compare how a seeded
                  sample moves from 10 to 1,000 fictional profiles.
                </p>
                <Link href="/dashboard" className="service-card-link">Inspect the synthetic panel <ArrowUpRight size={15} /></Link>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      <section className="landing-final-cta" id="about">
        <Reveal className="final-cta-content" y={34}>
          <span className="landing-overline">A FIRST EXPERIMENT IS READY</span>
          <h2>Take a closer look<br /><em>at the assumptions.</em></h2>
          <p>Open the sample dashboard to compare the three price points and panel sizes.</p>
          <motion.div whileHover={{ scale: 1.035 }} whileTap={{ scale: 0.98 }}>
            <Link className="hero-primary" href="/dashboard">Enter Population Lab <ArrowRight size={17} /></Link>
          </motion.div>
        </Reveal>
        <div className="landing-footer-line">
          <Link className="landing-brand" href="/" aria-label="Population Lab home">
            <span className="landing-brand-mark"><Orbit size={18} strokeWidth={1.7} /></span>
            <span>POPULATION <b>LAB</b></span>
          </Link>
          <span>SYNTHETIC PEOPLE · EXPLICIT ASSUMPTIONS</span>
          <Link className="footer-dashboard-link" href="/dashboard">Dashboard <ArrowUpRight size={13} /></Link>
        </div>
      </section>
    </main>
  );
}
