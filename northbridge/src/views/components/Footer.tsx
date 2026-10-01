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
          {/* Brand */}
          <div className="footer-brand">
            <button className="footer-logo-button" onClick={() => navigateTo('home')}>
              <img src={logo} alt="NorthBridge logo" className="footer-logo" />
              <span className="footer-brand-name">NorthBridge</span>
            </button>
            <p className="footer-copy">Gilmore IT and Computer Peripheral Equipment Trading</p>
          </div>

          {/* Links */}
          <div className="footer-column">
            <h2 className="footer-heading">Links</h2>
            <a
              className="footer-link"
              href="https://www.facebook.com/GilmoreITandComputerPeripheralEquipmentTrading"
              target="_blank"
              rel="noopener noreferrer"
            >
              Facebook
            </a>
          </div>

          {/* Contact Us */}
          <div className="footer-column">
            <h2 className="footer-heading">Contact Us</h2>
            <span className="footer-text">
              Email:{' '}
              <a className="footer-link" href="mailto:gilmoreitcomp@gmail.com">
                gilmoreitcomp@gmail.com
              </a>
            </span>
            <span className="footer-text">
              Contact No:{' '}
              <a className="footer-link" href="tel:+639998838760">
                0999 883 8760
              </a>
            </span>
          </div>
        </div>

        <div className="footer-bottom">
          <span>© {year} TFT. All rights reserved.</span>
          <span>Gilmore Commercial Plaza, Gilmore Avenue, Quezon City, Philippines</span>
        </div>
      </footer>

      <style>{`
        .site-footer {
          width: 100%;
          padding: 36px 64px 18px;
          box-sizing: border-box;
          background:
            linear-gradient(180deg, rgba(10, 11, 13, 0.2), rgba(10, 11, 13, 0.95)),
            #0a0b0d;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
          color: #FFFFFF;
        }

        .footer-inner {
          display: grid;
          grid-template-columns: minmax(240px, 1.2fr) minmax(120px, 0.5fr) minmax(280px, 1fr);
          align-items: start;
          gap: 40px;
          max-width: 1280px;
          margin: 0 auto;
        }

        .footer-brand {
          display: flex;
          flex-direction: column;
          gap: 10px;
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
          max-width: none;
          color: rgba(255, 255, 255, 0.66);
          font-size: 16px;
          line-height: 1.6;
          margin: 0;
        }

        .footer-column {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 10px;
        }

        .footer-heading {
          font-size: 17px;
          font-weight: 700;
          color: #FFFFFF;
          margin: 0 0 4px;
        }

        .footer-text {
          color: rgba(255, 255, 255, 0.7);
          font-size: 16px;
          line-height: 1.6;
          overflow-wrap: anywhere;
        }

        .footer-link {
          color: rgba(255, 255, 255, 0.9);
          font-size: 16px;
          line-height: 1.6;
          text-decoration: underline;
          text-underline-offset: 3px;
          overflow-wrap: anywhere;
          transition: color 0.2s ease;
        }

        .footer-link:hover {
          color: #FFFFFF;
        }

        .footer-bottom {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 8px 24px;
          max-width: 1280px;
          margin: 28px auto 0;
          padding-top: 14px;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
          color: rgba(255, 255, 255, 0.55);
          font-size: 14px;
          line-height: 1.5;
        }

        @media (max-width: 900px) {
          .site-footer {
            padding: 28px 24px 16px;
          }

          .footer-inner {
            grid-template-columns: 1fr;
            gap: 28px;
          }

          .footer-logo {
            width: 32px;
          }

          .footer-brand-name {
            font-size: 18px;
          }

          .footer-copy {
            font-size: 12px;
            max-width: none;
          }

          .footer-heading {
            font-size: 15px;
          }

          .footer-text,
          .footer-link {
            font-size: 12px;
          }

          .footer-bottom {
            flex-direction: column;
            align-items: flex-start;
            font-size: 12px;
          }
        }
      `}</style>
    </>
  );
};