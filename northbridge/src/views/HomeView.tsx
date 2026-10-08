import React, { useState, useEffect } from 'react';
import type { PageId } from '../models/NavigationModel';
import bgImage from '../assets/main bg.png'; // place the provided background image here
import heroDefaultImage from '../assets/hero.png';
import {
  fetchSiteContent,
  getCachedSiteContent,
  type SiteContent,
  DEFAULT_HERO_CAROUSEL,
} from '../lib/siteContentService';

interface HomeViewProps {
  navigateTo: (page: PageId) => void;
}

const HOW_IT_WORKS = [
  {
    num: 1,
    title: 'AI guide & support',
    desc: 'Every recommended part has an info button that explains, in plain language, why it was picked for your build.',
  },
  {
    num: 2,
    title: 'Alternative picks',
    desc: "Don't like the pick? Each slot comes with three ranked alternatives you can swap in with one click.",
  },
  {
    num: 3,
    title: 'Performance estimator',
    desc: 'Get an estimated performance score for any CPU + GPU pairing, before you commit.',
  },
];

export const HomeView: React.FC<HomeViewProps> = ({ navigateTo }) => {
  const [slides, setSlides] = useState<string[]>(() => {
    const cached = getCachedSiteContent();
    if (cached.homeHeroImages && cached.homeHeroImages.length > 0) {
      return cached.homeHeroImages;
    }
    if (cached.homeHeroImage) {
      return [cached.homeHeroImage];
    }
    return DEFAULT_HERO_CAROUSEL;
  });

  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    fetchSiteContent().then((c) => {
      if (c.homeHeroImages && c.homeHeroImages.length > 0) {
        setSlides(c.homeHeroImages);
      } else if (c.homeHeroImage) {
        setSlides([c.homeHeroImage]);
      }
    });

    const handleUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<SiteContent>;
      if (customEvent.detail) {
        if (customEvent.detail.homeHeroImages && customEvent.detail.homeHeroImages.length > 0) {
          setSlides(customEvent.detail.homeHeroImages);
        } else if (customEvent.detail.homeHeroImage) {
          setSlides([customEvent.detail.homeHeroImage]);
        }
      }
    };

    window.addEventListener('nb_site_content_updated', handleUpdate);
    return () => window.removeEventListener('nb_site_content_updated', handleUpdate);
  }, []);

  // 15 seconds auto-rotation
  useEffect(() => {
    if (slides.length <= 1 || isPaused) return;

    const timer = setInterval(() => {
      setActiveSlideIndex((prev) => (prev + 1) % slides.length);
    }, 15000);

    return () => clearInterval(timer);
  }, [slides.length, isPaused, activeSlideIndex]);

  const activeIndex = activeSlideIndex % slides.length;

  return (
    <div className="home-views">
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">AI Guided &amp; Compatibility Engine</span>
          <h1 className="hero-title">
            Pick Parts.
            <br />
            Calculate Performance.
            <br />
            Build your own <span className="gradient-text">PC</span>.
            <br />
            No guesswork.
          </h1>
          <p className="hero-desc">
            Northbridge checks compatibility, fits your budget, and tells you exactly where your
            build stands — before you spend a single peso.
          </p>
          <div className="hero-actions">
            <button className="btn btn-primary" onClick={() => navigateTo('builder' as PageId)}>
              Get Recommendations
            </button>
            <button className="btn btn-ghost" onClick={() => navigateTo('calculator' as PageId)}>
              Estimate Performance
            </button>
          </div>
        </div>

        {/* 15-second Card Carousel Showcase */}
        <div
          className="hero-carousel-container"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
        >
          <div className="carousel-card-deck">
            {/* Ambient Depth Card Layers */}
            <div className="card-layer card-layer-back" />
            <div className="card-layer card-layer-mid" />

            {/* Front Showcase Card */}
            <div className="card-layer card-layer-front">
              {slides.map((slide, idx) => (
                <div
                  key={idx}
                  className={`carousel-slide-item ${idx === activeIndex ? 'active' : ''}`}
                  aria-hidden={idx !== activeIndex}
                >
                  <img
                    src={slide || heroDefaultImage}
                    alt={`NorthBridge PC Build Visual ${idx + 1}`}
                    className="carousel-img"
                    loading={idx === 0 ? 'eager' : 'lazy'}
                  />
                </div>
              ))}

              {/* Contrast Vignette Gradient */}
              <div className="carousel-gradient-overlay" />

              {/* 15-second Animated Progress Bar */}
              <div className="carousel-progress-track">
                <div
                  key={`${activeIndex}-${isPaused}`}
                  className={`carousel-progress-bar ${isPaused ? 'paused' : ''}`}
                />
              </div>

              {/* Top Floating Badge */}
              <div className="carousel-top-badge">
                <span className="live-indicator-dot" />
                <span className="badge-text">Gilmore Showcase · {activeIndex + 1}/{slides.length}</span>
              </div>

              {/* Previous & Next Chevron Controls */}
              {slides.length > 1 && (
                <>
                  <button
                    type="button"
                    className="carousel-nav-btn prev-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveSlideIndex((prev) => (prev - 1 + slides.length) % slides.length);
                    }}
                    aria-label="Previous slide"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    className="carousel-nav-btn next-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveSlideIndex((prev) => (prev + 1) % slides.length);
                    }}
                    aria-label="Next slide"
                  >
                    ›
                  </button>
                </>
              )}

              {/* Bottom Indicators & Timer Hint */}
              {slides.length > 1 && (
                <div className="carousel-bottom-bar">
                  <div className="carousel-dots-group">
                    {slides.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className={`carousel-dot-btn ${idx === activeIndex ? 'active' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveSlideIndex(idx);
                        }}
                        aria-label={`Jump to slide ${idx + 1}`}
                      />
                    ))}
                  </div>
                  <span className="carousel-timer-hint">
                    {isPaused ? 'Paused' : '15s Auto-rotation'}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="how-it-works">
        <h2 className="section-title">How it works</h2>
        <div className="steps">
          {HOW_IT_WORKS.map((s) => (
            <div className="step-card" key={s.num}>
              <span className="step-number">{s.num}</span>
              <h3 className="step-title">{s.title}</h3>
              <p className="step-desc">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="about-us">
        <h2 className="section-title">About Us</h2>
        <div className="feature-card about-card">
          <p className="feature-desc">
            We understand the role computers play today. Computer systems are vital for both
            business and personal needs, and we specialize in providing advanced, reliable systems,
            installing effective software, and delivering ongoing, top-notch service. Our systems,
            service, and consulting capabilities are key to high performance and reliability,
            ensuring maximum productivity, profitability, and peace of mind.
          </p>
          <p className="feature-desc">
            Computerization has maximized and optimized the manpower and expenditure capabilities of
            every company, bridging worldwide business and even families while keeping life
            convenient and up to date with technology. With our center of operations in Quezon
            City, Gilmore IT and Computer Peripheral Equipment Trading has remained steadfast in
            responding to consumers’ computer demands despite stiff competition and new
            competitors. We supply brand new computer desktops and parts, laptops, monitors,
            printers, servers, workstations, networking, CCTVs, and all accessories and services in
            the Gilmore area.
          </p>
        </div>
      </section>

      <section className="features">
        <div className="feature-card">
          <h3 className="feature-title">Mission</h3>
          <p className="feature-desc">
            Is to provide high quality products that combine performance with value pricing while
            establishing a successful relationship with our customer’s.
          </p>
        </div>

        <div className="feature-card">
          <h3 className="feature-title">Vision</h3>
          <p className="feature-desc">
            Is to gain recognition as one of the Top Retail Store of quality computer and computer
            peripherals that is constantly Striving to meet the expected demands of our customer.
          </p>
        </div>

        <div className="feature-card">
          <h3 className="feature-title">Core Values</h3>
          <ul className="values-list">
            <li>Honesty and Integrity</li>
            <li>Excellent Execution</li>
            <li>Workforce Commitment</li>
            <li>Customer’s Success</li>
          </ul>
        </div>
      </section>

      <style>{`
        .home-views {
          position: relative;
          width: 100%;
          min-height: 100vh;
          color: #FFFFFF;
          box-sizing: border-box;
          padding: 0 64px 96px;
        }

        .home-views::before {
          content: "";
          position: fixed;
          inset: 0;
          z-index: -1;
          background-image: url(${bgImage});
          background-size: cover;
          background-position: center;
          background-repeat: no-repeat;
        }

        /* ---------- Hero: 50% text / 50% image ---------- */
        .hero {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 56px;
          padding: 40px 0 64px;
        }

        .hero-copy {
          flex: 1 1 0;
          min-width: 0;
          text-align: left;
        }

        /* ---------- Hero: 15-second Card Carousel Showcase ---------- */
        .hero-carousel-container {
          position: relative;
          flex: 1 1 0;
          min-width: 0;
          aspect-ratio: 16 / 10;
          user-select: none;
        }

        .carousel-card-deck {
          position: relative;
          width: 100%;
          height: 100%;
        }

        /* Ambient stacked depth card layers */
        .card-layer-back {
          position: absolute;
          inset: -10px -12px 10px 12px;
          border-radius: 26px;
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.22), rgba(94, 43, 79, 0.22));
          border: 1px solid rgba(255, 255, 255, 0.08);
          transform: rotate(-1.5deg) scale(0.975);
          opacity: 0.55;
          z-index: 1;
          pointer-events: none;
          filter: blur(1px);
        }

        .card-layer-mid {
          position: absolute;
          inset: -5px 8px 5px -8px;
          border-radius: 25px;
          background: linear-gradient(135deg, rgba(170, 59, 255, 0.18), rgba(18, 0, 183, 0.18));
          border: 1px solid rgba(255, 255, 255, 0.1);
          transform: rotate(1deg) scale(0.988);
          opacity: 0.75;
          z-index: 2;
          pointer-events: none;
        }

        .card-layer-front {
          position: relative;
          width: 100%;
          height: 100%;
          border-radius: 24px;
          background: #0a0b0d;
          border: 1px solid rgba(255, 255, 255, 0.16);
          overflow: hidden;
          box-shadow: 0 24px 50px rgba(0, 0, 0, 0.65), 0 0 35px rgba(170, 59, 255, 0.15);
          z-index: 3;
        }

        .carousel-slide-item {
          position: absolute;
          inset: 0;
          opacity: 0;
          transition: opacity 0.8s cubic-bezier(0.4, 0, 0.2, 1), transform 0.8s cubic-bezier(0.4, 0, 0.2, 1);
          transform: scale(1.03);
          pointer-events: none;
        }

        .carousel-slide-item.active {
          opacity: 1;
          transform: scale(1);
          pointer-events: auto;
        }

        .carousel-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: center;
          display: block;
        }

        .carousel-gradient-overlay {
          position: absolute;
          inset: 0;
          background: linear-gradient(
            180deg,
            rgba(10, 11, 13, 0.45) 0%,
            transparent 30%,
            transparent 65%,
            rgba(10, 11, 13, 0.8) 100%
          );
          pointer-events: none;
          z-index: 4;
        }

        /* 15s Timer bar across top */
        .carousel-progress-track {
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 3px;
          background: rgba(255, 255, 255, 0.12);
          z-index: 10;
          overflow: hidden;
        }

        .carousel-progress-bar {
          height: 100%;
          width: 0%;
          background: linear-gradient(90deg, #aa3bff, #00f0ff);
          animation: carousel15s linear 15s forwards;
        }

        .carousel-progress-bar.paused {
          animation-play-state: paused;
        }

        @keyframes carousel15s {
          from {
            width: 0%;
          }
          to {
            width: 100%;
          }
        }

        /* Top badge */
        .carousel-top-badge {
          position: absolute;
          top: 14px;
          left: 14px;
          z-index: 8;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          background: rgba(10, 11, 13, 0.75);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          border: 1px solid rgba(255, 255, 255, 0.18);
          padding: 6px 12px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 600;
          color: #FFFFFF;
        }

        .live-indicator-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #10b981;
          box-shadow: 0 0 8px #10b981;
          animation: pulseDot 2s infinite ease-in-out;
        }

        @keyframes pulseDot {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.35; transform: scale(0.85); }
        }

        /* Arrow navigation buttons */
        .carousel-nav-btn {
          position: absolute;
          top: 50%;
          transform: translateY(-50%);
          width: 38px;
          height: 38px;
          border-radius: 50%;
          background: rgba(10, 11, 13, 0.65);
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          border: 1px solid rgba(255, 255, 255, 0.2);
          color: #FFFFFF;
          font-size: 24px;
          line-height: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          z-index: 8;
          transition: all 0.2s ease;
          padding: 0;
        }

        .carousel-nav-btn:hover {
          background: rgba(170, 59, 255, 0.85);
          border-color: rgba(255, 255, 255, 0.4);
          transform: translateY(-50%) scale(1.08);
        }

        .prev-btn {
          left: 14px;
        }

        .next-btn {
          right: 14px;
        }

        /* Bottom Controls & Indicators */
        .carousel-bottom-bar {
          position: absolute;
          bottom: 14px;
          left: 14px;
          right: 14px;
          z-index: 8;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }

        .carousel-dots-group {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: rgba(10, 11, 13, 0.6);
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          border: 1px solid rgba(255, 255, 255, 0.15);
          padding: 6px 10px;
          border-radius: 999px;
        }

        .carousel-dot-btn {
          width: 8px;
          height: 8px;
          border-radius: 999px;
          border: none;
          background: rgba(255, 255, 255, 0.35);
          cursor: pointer;
          padding: 0;
          transition: all 0.25s ease;
        }

        .carousel-dot-btn.active {
          width: 22px;
          background: linear-gradient(90deg, #aa3bff, #00f0ff);
        }

        .carousel-timer-hint {
          font-size: 11px;
          font-weight: 500;
          color: rgba(255, 255, 255, 0.7);
          background: rgba(10, 11, 13, 0.6);
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          border: 1px solid rgba(255, 255, 255, 0.15);
          padding: 4px 10px;
          border-radius: 999px;
        }

        .eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          max-width: 100%;
          font-size: 12px;
          font-weight: 500;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          padding: 8px 16px;
          border-radius: 999px;
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.1), rgba(94, 43, 79, 0.1));
          border: 1px solid rgba(255, 255, 255, 0.15);
          color: #FFFFFF;
          margin-bottom: 24px;
        }

        .hero-title {
          font-size: 64px;
          font-weight: 700;
          line-height: 1.1;
          margin: 0 0 24px;
        }

        .gradient-text {
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
        }

        .hero-desc {
          font-size: 18px;
          line-height: 1.6;
          color: rgba(255, 255, 255, 0.7);
          margin: 0 0 32px;
        }

        .hero-actions {
          display: flex;
          justify-content: flex-start;
          gap: 16px;
          flex-wrap: wrap;
        }

        .btn {
          flex: 1 1 220px;       /* side by side when there's room, stacked when not */
          min-width: 0;
          font-family: inherit;
          font-size: 18px;
          font-weight: 500;
          padding: 16px 24px;
          text-align: center;
          border-radius: 999px;
          border: none;
          cursor: pointer;
        }

        .btn-primary {
          background: linear-gradient(135deg, #1200B7, #5E2B4F);
          color: #FFFFFF;
        }

        .btn-ghost {
          background: transparent;
          border: 1px solid rgba(255, 255, 255, 0.3);
          color: #FFFFFF;
        }

        /* ---------- Mission / Vision / Core Values ---------- */
        .features {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 24px;
          padding: 0 0 80px;
        }

        .feature-card {
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.1), rgba(94, 43, 79, 0.1));
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 16px;
          padding: 32px;
        }

        .feature-title {
          font-size: 24px;
          font-weight: 700;
          margin: 0 0 12px;
        }

        .feature-desc {
          font-size: 18px;
          font-weight: 400;
          line-height: 1.6;
          color: rgba(255, 255, 255, 0.7);
          margin: 0;
        }

        .values-list {
          margin: 0;
          padding-left: 22px;
          font-size: 18px;
          font-weight: 400;
          line-height: 1.8;
          color: rgba(255, 255, 255, 0.7);
          list-style: disc;
        }

        /* ---------- How it works ---------- */
        .how-it-works {
          padding: 0 0 64px;
        }

        .section-title {
          font-size: 64px;
          font-weight: 700;
          margin: 0 0 20px;
        }

        .steps {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 24px;
        }

        .step-card {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .step-number {
          width: 32px;
          height: 32px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 8px;
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.1), rgba(94, 43, 79, 0.1));
          border: 1px solid rgba(255, 255, 255, 0.15);
          font-size: 12px;
          font-weight: 500;
          color: #FFFFFF;
        }

        .step-title {
          font-size: 24px;
          font-weight: 500;
          margin: 0;
        }

        .step-desc {
          font-size: 18px;
          font-weight: 400;
          line-height: 1.6;
          color: rgba(255, 255, 255, 0.7);
          margin: 0;
        }

        /* ---------- About Us ---------- */
        .about-us {
          padding: 0 0 25px;
        }

        .about-card .feature-desc + .feature-desc {
          margin-top: 16px;
        }

        /* ---------- Smaller desktops: keep the hero title from wrapping awkwardly in a 50% column ---------- */
        @media (max-width: 1400px) {
          .hero-title {
            font-size: 48px;
          }
        }

        /* ---------- Tablet: stack everything ---------- */
        @media (max-width: 960px) {
          .home-views {
            padding: 0 32px 72px;
          }

          .hero {
            flex-direction: column;
            align-items: stretch;
            gap: 32px;
            padding: 32px 0 48px;
          }

          .hero-copy {
            flex: none;
            text-align: center;
          }

          .hero-actions {
            justify-content: center;
          }

          .hero-carousel-container {
            flex: none;
            width: 100%;
            max-width: 680px;
            margin: 0 auto;
          }

          .features {
            grid-template-columns: 1fr;
            padding-bottom: 56px;
          }

          .steps {
            grid-template-columns: 1fr;
            gap: 28px;
          }

          .section-title {
            font-size: 48px;
            margin-bottom: 28px;
          }
        }

        /* ---------- Mobile font sizes: 12 / 15 / 18 / 24 / 32 ---------- */
        @media (max-width: 600px) {
          .home-views {
            padding: 0 20px 56px;
          }

          .hero {
            padding: 24px 0 40px;
            gap: 28px;
          }

          .hero-carousel-container {
            border-radius: 16px;
          }

          .card-layer-back,
          .card-layer-mid {
            display: none;
          }

          .card-layer-front {
            border-radius: 16px;
          }

          .carousel-nav-btn {
            width: 32px;
            height: 32px;
            font-size: 20px;
          }

          .prev-btn {
            left: 8px;
          }

          .next-btn {
            right: 8px;
          }

          .carousel-top-badge {
            top: 10px;
            left: 10px;
            font-size: 10px;
            padding: 4px 10px;
          }

          .carousel-bottom-bar {
            bottom: 10px;
            left: 10px;
            right: 10px;
          }

          .carousel-timer-hint {
            display: none;
          }

          .eyebrow {
            font-size: 10px;
            margin-bottom: 20px;
          }

          .hero-title {
            font-size: 32px;
            margin-bottom: 16px;
          }

          .hero-desc {
            font-size: 12px;
            margin-bottom: 24px;
          }

          .hero-actions {
            flex-direction: row;
            flex-wrap: nowrap;
            gap: 10px;
          }

          .btn {
            flex: 1 1 0;
            width: auto;
            font-size: 12px;
            padding: 12px 8px;
          }

          .features {
            gap: 16px;
            padding-bottom: 20px;
          }

          .feature-card {
            padding: 20px;
          }

          .feature-title {
            font-size: 24px;
            margin-bottom: 8px;
          }

          .feature-desc,
          .values-list {
            font-size: 15px;
          }

          .how-it-works,
          .about-us {
            padding-bottom: 40px;
          }

          .section-title {
            font-size: 32px;
            margin-bottom: 24px;
          }

          .steps {
            gap: 24px;
          }

          .step-card {
            gap: 12px;
          }

          .step-title {
            font-size: 18px;
          }

          .step-desc {
            font-size: 15px;
          }
        }
      `}</style>
    </div>
  );
};