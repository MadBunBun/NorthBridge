import React from 'react';
import { useCalculatorViewModel } from '../viewmodels/useCalculatorViewModel';

export const CalculatorView: React.FC = () => {
  const {
    input,
    updateInput,
    result,
    loadCurrentBuildPrice
  } = useCalculatorViewModel();

  return (
    <div className="view-container calculator-view animate-fade-in">
      <div className="view-header">
        <h1 className="view-title">Price & Build Calculator</h1>
        <p className="view-subtitle">Adjust custom variables like delivery, tax, assembly markup, and special discounts to estimate the total final invoice of your setup.</p>
      </div>

      <div className="calculator-layout">
        {/* Left column: Inputs */}
        <div className="calculator-card input-card">
          <h3>Pricing Adjustments</h3>
          
          <div className="input-group-row">
            <div className="form-group">
              <label>Parts Base Cost ($)</label>
              <div className="input-with-action">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={input.baseCost}
                  onChange={(e) => updateInput('baseCost', parseFloat(e.target.value) || 0)}
                />
                <button className="btn btn-secondary btn-xs" onClick={loadCurrentBuildPrice}>
                  Load Current Build
                </button>
              </div>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label>Tax Rate (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={input.taxRate}
                onChange={(e) => updateInput('taxRate', parseFloat(e.target.value) || 0)}
              />
            </div>

            <div className="form-group">
              <label>Assembly Fee ($)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={input.assemblyFee}
                onChange={(e) => updateInput('assemblyFee', parseFloat(e.target.value) || 0)}
              />
            </div>

            <div className="form-group">
              <label>Delivery Fee ($)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={input.deliveryFee}
                onChange={(e) => updateInput('deliveryFee', parseFloat(e.target.value) || 0)}
              />
            </div>

            <div className="form-group">
              <label>Discount Amount</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={input.customDiscount}
                onChange={(e) => updateInput('customDiscount', parseFloat(e.target.value) || 0)}
              />
            </div>
          </div>

          <div className="form-group discount-type-group">
            <label>Discount Type</label>
            <div className="radio-tabs">
              <button
                className={`radio-tab ${input.discountType === 'percentage' ? 'active' : ''}`}
                onClick={() => updateInput('discountType', 'percentage')}
              >
                Percentage (%)
              </button>
              <button
                className={`radio-tab ${input.discountType === 'fixed' ? 'active' : ''}`}
                onClick={() => updateInput('discountType', 'fixed')}
              >
                Fixed Amount ($)
              </button>
            </div>
          </div>
        </div>

        {/* Right column: Invoice Breakdown */}
        <div className="calculator-card results-card">
          <h3>Invoice Summary</h3>
          
          <div className="invoice-lines">
            <div className="invoice-line">
              <span className="line-label">Parts & Assembly Base:</span>
              <span className="line-value">${(Number(input.baseCost) + Number(input.assemblyFee)).toFixed(2)}</span>
            </div>
            
            <div className="invoice-line">
              <span className="line-label">Delivery Fee:</span>
              <span className="line-value">${Number(input.deliveryFee).toFixed(2)}</span>
            </div>

            <div className="invoice-line subtotal-line">
              <span className="line-label">Gross Subtotal:</span>
              <span className="line-value">${result.subtotal.toFixed(2)}</span>
            </div>

            <div className="invoice-line discount-line">
              <span className="line-label">Discount Applied ({input.discountType === 'percentage' ? `${input.customDiscount}%` : '$' + input.customDiscount}):</span>
              <span className="line-value text-green">-${result.discountAmount.toFixed(2)}</span>
            </div>

            <div className="invoice-line">
              <span className="line-label">Tax ({(input.taxRate).toFixed(2)}%):</span>
              <span className="line-value">${result.taxAmount.toFixed(2)}</span>
            </div>

            <div className="invoice-line total-line">
              <span className="line-label">Estimated Total Invoice:</span>
              <span className="line-value price-total">${result.total.toFixed(2)}</span>
            </div>
          </div>
          
          <div className="calculator-note">
            Estimate generated dynamically based on active local inputs. Discretionary sales tax rules and custom carrier rates may apply.
          </div>
        </div>
      </div>
    </div>
  );
};
