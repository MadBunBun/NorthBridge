import React, { useState } from 'react';
import type { PageId } from '../../models/NavigationModel';
import type { useAuthViewModel } from '../../viewmodels/useAuthViewModel';
import { AdminLayout } from './AdminShared';
import { AdminBuilderFilterEditor } from './AdminBuilderFilterEditor';

interface AdminBuilderProps {
  navigateTo: (page: PageId) => void;
  authVM: ReturnType<typeof useAuthViewModel>;
}

export const AdminBuilder: React.FC<AdminBuilderProps> = ({ navigateTo, authVM }) => {
  const [showFilterEditor, setShowFilterEditor] = useState(false);

  // If the admin chooses to view/edit the algorithm, show the complete filter editor
  if (showFilterEditor) {
    return (
      <AdminBuilderFilterEditor
        navigateTo={navigateTo}
        authVM={authVM}
        onBack={() => setShowFilterEditor(false)}
      />
    );
  }

  return (
    <AdminLayout
      title="Builder"
      subtitle="Manage the PC Builder tool, compatibility engine, and configuration."
      currentPage="admin-builder"
      navigateTo={navigateTo}
      authVM={authVM}
    >
      <div className="builder-placeholder-container">
        {/* Main Hero Placeholder Card */}
        <div className="builder-hero-card">
          <div className="builder-hero-icon-wrap">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4" y="4" width="16" height="16" rx="2" />
              <rect x="9" y="9" width="6" height="6" />
              <path d="M15 2v2M9 2v2M15 20v2M9 20v2M2 15h2M2 9h2M20 15h2M20 9h2" />
            </svg>
          </div>
          <div className="builder-hero-text">
            <div className="builder-hero-title-row">
              <h2 className="builder-hero-title">PC Builder Management</h2>
              <span className="builder-status-pill">Ready</span>
            </div>
            <p className="builder-hero-desc">
              Customer-facing PC Builder workspace is active. The constraint satisfaction solver validates hardware compatibility, socket types, wattage, and physical dimensions in real time.
            </p>
          </div>
        </div>

        {/* Feature Overview Grid */}
        <div className="builder-grid">
          <div className="builder-card">
            <div className="builder-card-head">
              <span className="builder-card-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
              </span>
              <span className="builder-card-badge active">Active</span>
            </div>
            <h3 className="builder-card-title">Compatibility Engine</h3>
            <p className="builder-card-desc">
              Automated hardware validation rules enforce socket matching (AM4/AM5/LGA1700), motherboard RAM clearances, GPU length, and PSU wattage overhead.
            </p>
          </div>

          <div className="builder-card">
            <div className="builder-card-head">
              <span className="builder-card-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="4" y1="21" x2="4" y2="14" />
                  <line x1="4" y1="10" x2="4" y2="3" />
                  <line x1="12" y1="21" x2="12" y2="12" />
                  <line x1="12" y1="8" x2="12" y2="3" />
                  <line x1="20" y1="21" x2="20" y2="16" />
                  <line x1="20" y1="12" x2="20" y2="3" />
                  <line x1="1" y1="14" x2="7" y2="14" />
                  <line x1="9" y1="8" x2="15" y2="8" />
                  <line x1="17" y1="16" x2="23" y2="16" />
                </svg>
              </span>
              <span className="builder-card-badge configured">Configured</span>
            </div>
            <h3 className="builder-card-title">Recommendation Weights</h3>
            <p className="builder-card-desc">
              Mathematical scoring functions calculate optimal part combinations based on target use cases (Gaming, Productivity, Office, Content Creation).
            </p>
          </div>

          <div className="builder-card">
            <div className="builder-card-head">
              <span className="builder-card-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                  <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                  <line x1="12" y1="22.08" x2="12" y2="12" />
                </svg>
              </span>
              <span className="builder-card-badge synced">Inventory Synced</span>
            </div>
            <h3 className="builder-card-title">Gilmore IT Catalog</h3>
            <p className="builder-card-desc">
              Real-time synchronization with published PC parts in Supabase, keeping stock, pricing in PHP (₱), and benchmark scores up to date.
            </p>
          </div>
        </div>

        {/* Hidden / Preserved Editor Access Banner */}
        <div className="builder-access-banner">
          <div className="builder-access-text">
            <h4 className="builder-access-title">Builder Filter & Weight Editor</h4>
            <p className="builder-access-desc">
              Configure use case presets, variable percentages, budget brackets, brand filter chips, and Gemini AI equation optimizations.
            </p>
          </div>
          <button
            type="button"
            className="btn-open-editor"
            onClick={() => setShowFilterEditor(true)}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            <span>Open Filter & Algorithm Editor</span>
          </button>
        </div>
      </div>

      <style>{`
        .builder-placeholder-container {
          display: flex;
          flex-direction: column;
          gap: 24px;
          width: 100%;
        }

        .builder-hero-card {
          display: flex;
          align-items: center;
          gap: 24px;
          background: linear-gradient(135deg, rgba(18, 0, 183, 0.18), rgba(94, 43, 79, 0.18));
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 20px;
          padding: 28px 32px;
          box-shadow: 0 12px 32px rgba(0, 0, 0, 0.4);
        }

        .builder-hero-icon-wrap {
          width: 64px;
          height: 64px;
          border-radius: 16px;
          background: linear-gradient(135deg, rgba(140, 160, 255, 0.2), rgba(168, 85, 247, 0.2));
          border: 1px solid rgba(255, 255, 255, 0.2);
          display: flex;
          align-items: center;
          justify-content: center;
          color: #c7d2fe;
          flex-shrink: 0;
        }

        .builder-hero-text {
          flex: 1;
        }

        .builder-hero-title-row {
          display: flex;
          align-items: center;
          gap: 14px;
          margin-bottom: 6px;
        }

        .builder-hero-title {
          font-size: 22px;
          font-weight: 700;
          color: #FFFFFF;
          margin: 0;
        }

        .builder-status-pill {
          display: inline-flex;
          align-items: center;
          padding: 4px 10px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 600;
          background: rgba(16, 185, 129, 0.15);
          border: 1px solid rgba(16, 185, 129, 0.35);
          color: #6ee7b7;
          letter-spacing: 0.03em;
          text-transform: uppercase;
        }

        .builder-hero-desc {
          font-size: 14px;
          color: rgba(255, 255, 255, 0.65);
          line-height: 1.5;
          margin: 0;
        }

        .builder-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
          gap: 20px;
        }

        .builder-card {
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.04), rgba(255, 255, 255, 0.01));
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 18px;
          padding: 24px;
          display: flex;
          flex-direction: column;
          transition: transform 0.15s ease, border-color 0.15s ease;
        }

        .builder-card:hover {
          border-color: rgba(255, 255, 255, 0.22);
          transform: translateY(-2px);
        }

        .builder-card-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 16px;
        }

        .builder-card-icon {
          width: 40px;
          height: 40px;
          border-radius: 10px;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.12);
          display: flex;
          align-items: center;
          justify-content: center;
          color: #a5b4fc;
        }

        .builder-card-badge {
          font-size: 11px;
          font-weight: 600;
          padding: 3px 8px;
          border-radius: 6px;
          letter-spacing: 0.02em;
        }

        .builder-card-badge.active {
          background: rgba(16, 185, 129, 0.15);
          color: #6ee7b7;
          border: 1px solid rgba(16, 185, 129, 0.25);
        }

        .builder-card-badge.configured {
          background: rgba(99, 102, 241, 0.15);
          color: #a5b4fc;
          border: 1px solid rgba(99, 102, 241, 0.25);
        }

        .builder-card-badge.synced {
          background: rgba(168, 85, 247, 0.15);
          color: #d8b4fe;
          border: 1px solid rgba(168, 85, 247, 0.25);
        }

        .builder-card-title {
          font-size: 17px;
          font-weight: 700;
          color: #FFFFFF;
          margin: 0 0 8px;
        }

        .builder-card-desc {
          font-size: 13px;
          color: rgba(255, 255, 255, 0.55);
          line-height: 1.5;
          margin: 0;
        }

        .builder-access-banner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 20px;
          background: rgba(255, 255, 255, 0.03);
          border: 1px dashed rgba(255, 255, 255, 0.18);
          border-radius: 18px;
          padding: 24px 28px;
          margin-top: 8px;
        }

        .builder-access-title {
          font-size: 16px;
          font-weight: 700;
          color: #FFFFFF;
          margin: 0 0 4px;
        }

        .builder-access-desc {
          font-size: 13px;
          color: rgba(255, 255, 255, 0.5);
          margin: 0;
        }

        .btn-open-editor {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          background: linear-gradient(135deg, rgba(99, 102, 241, 0.2), rgba(168, 85, 247, 0.2));
          border: 1px solid rgba(168, 85, 247, 0.4);
          color: #e9d5ff;
          padding: 10px 18px;
          border-radius: 10px;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          font-family: inherit;
          white-space: nowrap;
          transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
        }

        .btn-open-editor:hover {
          background: linear-gradient(135deg, rgba(99, 102, 241, 0.35), rgba(168, 85, 247, 0.35));
          border-color: rgba(168, 85, 247, 0.65);
          color: #ffffff;
        }

        @media (max-width: 768px) {
          .builder-hero-card {
            flex-direction: column;
            align-items: flex-start;
          }
          .builder-access-banner {
            flex-direction: column;
            align-items: flex-start;
          }
        }
      `}</style>
    </AdminLayout>
  );
};
