import React from 'react';
import type { PageId } from '../models/NavigationModel';

interface BuildsViewProps {
  navigateTo: (page: PageId) => void;
  onRefreshBuilderState: () => void;
}

export const BuildsView: React.FC<BuildsViewProps> = ({ navigateTo, onRefreshBuilderState }) => {
  // TS/JS logic at the top

  return (
    <div className="clean-view builds-view">
      {/* HTML in the middle */}
      <div className="message-container">
        <h1 className="page-title">this is the current page: Builds</h1>
        <p className="page-desc">Load or delete your configurations in the saved workbench catalog.</p>
      </div>

      {/* CSS at the bottom of return() */}
      <style>{`
        .clean-view {
          display: flex;
          align-items: center;
          justify-content: center;
          min-height: 50vh;
          padding: 2rem;
        }
        .message-container {
          background: #13151a;
          border: 1px solid #2e323d;
          border-radius: 12px;
          padding: 3rem;
          text-align: center;
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
          max-width: 500px;
          width: 100%;
        }
        .page-title {
          font-size: 1.8rem;
          color: #c084fc;
          margin-bottom: 1rem;
        }
        .page-desc {
          color: #9ca3af;
          font-size: 1rem;
        }
      `}</style>
    </div>
  );
};
