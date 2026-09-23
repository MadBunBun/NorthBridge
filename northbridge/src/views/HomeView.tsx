import React, { useState, useEffect } from 'react';
import type { PageId } from '../models/NavigationModel';
import bgImage from '../assets/main bg.png'; // place the provided background image here
import heroDefaultImage from '../assets/hero.png';
import { fetchSiteContent, getCachedSiteContent, type SiteContent } from '../lib/siteContentService';

interface HomeViewProps {
  navigateTo: (page: PageId) => void;
}

const FEATURES = [
  {
    tag: '01 · Explains',
    title: 'AI guide & support',
    desc: 'Every recommended part has an info button that explains, in plain language, why it was picked for your build.',
  },
  {
    tag: '02 · Suggests',
    title: 'Alternative picks',
    desc: "Don't like the pick? Each slot comes with three ranked alternatives you can swap in with one click.",
  },
  {
    tag: '03 · Predicts',
    title: 'Performance estimator',
    desc: 'Get an estimated performance score for any CPU + GPU pairing, before you commit.',
  },
];

const STEPS = [
  {
    num: 1,
    title: 'Set your preference & use case',
    desc: "Tell the recommender what you're building for and how much you want to spend.",
  },
  {
    num: 2,
    title: 'Get a full recommendation',
    desc: 'Every slot is filled with a reasoned pick, backed by an explanation and three alternatives.',
  },
  {
    num: 3,
    title: 'Ask the AI, refine, save',
    desc: 'Chat with NorthBridge AI in the corner any time you want a second opinion.',
  },
];

export const HomeView: React.FC<HomeViewProps> = ({ navigateTo }) => {
  const [heroImage, setHeroImage] = useState<string | null>(getCachedSiteContent().homeHeroImage);

  useEffect(() => {
    fetchSiteContent().then((c) => {
      setHeroImage(c.homeHeroImage);
    });

    const handleUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<SiteContent>;
      if (customEvent.detail) {
        setHeroImage(customEvent.detail.homeHeroImage);
      }
    };

    window.addEventListener('nb_site_content_updated', handleUpdate);
    return () => window.removeEventListener('nb_site_content_updated', handleUpdate);
  }, []);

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

        <div className="hero-visual">
          <img
            src={heroImage || heroDefaultImage}
            alt="NorthBridge PC Build Visual"
            className="hero-visual-img"
          />
        </div>
      </section>

      <section className="features">
        {FEATURES.map((f) => (
          <div className="feature-card" key={f.tag}>
            <span className="feature-tag">{f.tag}</span>
            <h3 className="feature-title">{f.title}</h3>
            <p className="feature-desc">{f.desc}</p>
          </div>
        ))}
      </section>

      <section className="how-it-works">
        <h2 className="section-title">How it works</h2>
        <div className="steps">
          {STEPS.map((s) => (
            <div className="step-card" key={s.num}>
              <span className="step-number">{s.num}</span>
              <h3 className="step-title">{s.title}</h3>
              <p className="step-desc">{s.desc}</p>
            </div>
          ))}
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
          /* background-image/size/position/repeat/attachment removed from here */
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

        .hero {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 56px;
          padding: 40px 0 64px;
        }

        .hero-copy {
          max-width: 680px;   /* was 560px — more room for "Calculate Performance." to fit one line */
          text-align: left;
        }

        .hero-visual {
          flex: 0 0 600px;    /* was flex: 1 — fixed slimmer width instead of growing */
          min-height: 450px;
          border-radius: 24px;
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.1), rgba(94, 43, 79, 0.1));
          border: 1px solid rgba(255, 255, 255, 0.12);
          overflow: hidden;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .hero-visual-img {
          width: 100%;
          height: 100%;
          min-height: 450px;
          object-fit: cover;
          display: block;
        }

        .eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 8px;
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
          gap: 20px;          /* was 16px — spreads the two buttons further apart */
          flex-wrap: wrap;
        }

        .btn {
          font-size: 18px;
          font-weight: 500;
          padding: 16px 28px;
          min-width: 330px;      /* set both buttons to at least this wide */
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

        .features {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 24px;
          padding: 0px 0 80px;
        }

        .feature-card {
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.1), rgba(94, 43, 79, 0.1));
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 16px;
          padding: 32px;
        }

        .feature-tag {
          display: block;
          font-size: 12px;
          font-weight: 500;
          color: #FFFFFF;
          margin-bottom: 16px;
        }

        .feature-title {
          font-size: 24px;
          font-weight: 700;
          margin: 0 0 12px;
        }

        .feature-desc {
          font-size: 18px;
          font-weight: 400;
          color: rgba(255, 255, 255, 0.7);
          margin: 0;
        }

        .how-it-works {
          padding: 0px 0 64px;
        }

        .section-title {
          font-size: 64px;
          font-weight: 700;
          margin: 0 0 40px;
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
          color: rgba(255, 255, 255, 0.7);
          margin: 0;
        }

        @media (max-width: 960px) {
          .hero {
            flex-direction: column;
          }
          .hero-copy {
            text-align: center;
          }
          .hero-actions {
            justify-content: center;
          }
          .features,
          .steps {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
};