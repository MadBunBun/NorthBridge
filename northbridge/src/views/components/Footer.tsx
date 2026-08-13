import React from 'react';
import type { PageId } from '../../models/NavigationModel';
import logo from '../../assets/logo.svg';

interface FooterProps {
  navigateTo: (page: PageId) => void;
}

export const Footer: React.FC<FooterProps> = ({ navigateTo }) => {
  const year = new Date().getFullYear();

  return (
    <>
      <footer className="site-footer">
        <div className="footer-inner">
          <div className="footer-brand">
            <button className="footer-logo-button" onClick={() => navigateTo('home')}>
              <img src={logo} alt="NorthBridge logo" className="footer-logo" />
              <span className="footer-brand-name">NorthBridge</span>
            </button>
            <p className="footer-copy">
              AI-guided PC planning for compatibility, performance, and budget-aware part choices.
            </p>
          </div>

            <div className="footer-column">
              <h2 className="footer-heading">TOOLS</h2>
              <button className="footer-link" onClick={() => navigateTo('calculator')}>
                Bottleneck Calculator
              </button>
              <button className="footer-link" onClick={() => navigateTo('builder')}>
                Build Recommendations
              </button>
              <button className="footer-link" onClick={() => navigateTo('products')}>
                Parts Catalog
              </button>
            </div>

            <div className="footer-column">
              <h2 className="footer-heading">Contact</h2>
              <span className="footer-text">Gilmore IT and Computer Peripheral Equipment Trading</span>
              <span className="footer-text">northbridgeitservice@gmail.com</span>
              <span className="footer-text">Quezon City, Philippines</span>
            </div>
          </div>

        <div className="footer-bottom">
          <span>© {year} Northbridge Group. All rights reserved.</span>
          <span>Built for smarter PC decisions.</span>
        </div>
      </footer>

      <style>{`
        .site-footer {
          width: 100%;
          padding: 56px 64px 28px;
          background:
            linear-gradient(180deg, rgba(10, 11, 13, 0.2), rgba(10, 11, 13, 0.95)),
            #0a0b0d;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
          color: #FFFFFF;
        }

        .footer-inner {
          display: grid;
          grid-template-columns: minmax(240px, 1.2fr) minmax(180px, 0.7fr) minmax(280px, 1fr);
          align-items: start;
          gap: 48px;
          max-width: 1280px;
          margin: 0 auto;
        }

        .footer-brand {
          display: flex;
          flex-direction: column;
          gap: 18px;
        }

        .footer-logo-button {
          display: inline-flex;
          align-items: center;
          gap: 12px;
          width: fit-content;
          background: transparent;
          border: none;
          color: #FFFFFF;
          font-family: inherit;
          cursor: pointer;
          padding: 0;
        }

        .footer-logo {
          width: 42px;
          height: auto;
        }

        .footer-brand-name {
          font-size: 22px;
          font-weight: 700;
        }

        .footer-copy {
          max-width: 380px;
          color: rgba(255, 255, 255, 0.66);
          font-size: 16px;
          line-height: 1.6;
          margin: 0;
        }

        .footer-column {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 12px;
        }

        .footer-heading {
          font-size: 14px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.08em;
          color: rgba(255, 255, 255, 0.9);
          margin: 0 0 4px;
        }

        .footer-link {
          background: transparent;
          border: none;
          color: rgba(255, 255, 255, 0.62);
          font-family: inherit;
          font-size: 15px;
          line-height: 1.4;
          padding: 0;
          text-align: left;
          cursor: pointer;
          transition: color 0.2s ease;
        }

        .footer-link:hover {
          color: #FFFFFF;
        }

        .footer-text {
          color: rgba(255, 255, 255, 0.62);
          font-size: 15px;
          line-height: 1.5;
        }

        .footer-bottom {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 24px;
          max-width: 1280px;
          margin: 44px auto 0;
          padding-top: 24px;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
          color: rgba(255, 255, 255, 0.5);
          font-size: 14px;
        }

        @media (max-width: 900px) {
          .site-footer {
            padding: 44px 28px 24px;
          }

          .footer-inner {
            grid-template-columns: 1fr;
            gap: 36px;
          }

          .footer-bottom {
            align-items: flex-start;
            flex-direction: column;
          }
        }
      `}</style>
    </>
  );
};
