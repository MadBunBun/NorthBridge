import { useState, useMemo } from 'react';
import type { CalculatorInput, CalculatorResult } from '../models/BuildModel';

export function useCalculatorViewModel() {
  // Try to load initial price from the builder's current build
  const getInitialBaseCost = () => {
    try {
      const saved = localStorage.getItem('northbridge_current_build');
      if (saved) {
        const parts = JSON.parse(saved);
        return Object.values(parts).reduce((sum: number, product: any) => {
          return sum + (product ? product.price : 0);
        }, 0);
      }
    } catch (e) {
      console.error(e);
    }
    return 1000; // Default fallback
  };

  const [input, setInput] = useState<CalculatorInput>({
    baseCost: getInitialBaseCost(),
    deliveryFee: 25.00,
    taxRate: 8.25,
    customDiscount: 10,
    discountType: 'percentage',
    assemblyFee: 50.00
  });

  const updateInput = (key: keyof CalculatorInput, value: number | 'fixed' | 'percentage') => {
    setInput(prev => ({
      ...prev,
      [key]: value
    }));
  };

  // Live recalculate when input changes
  const result = useMemo<CalculatorResult>(() => {
    const subtotal = Number(input.baseCost) + Number(input.assemblyFee) + Number(input.deliveryFee);
    
    let discountAmount = 0;
    if (input.discountType === 'percentage') {
      discountAmount = subtotal * (Number(input.customDiscount) / 100);
    } else {
      discountAmount = Number(input.customDiscount);
    }

    const subtotalAfterDiscount = Math.max(0, subtotal - discountAmount);
    const taxAmount = subtotalAfterDiscount * (Number(input.taxRate) / 100);
    const total = subtotalAfterDiscount + taxAmount;

    return {
      subtotal,
      taxAmount,
      discountAmount,
      total
    };
  }, [input]);

  const loadCurrentBuildPrice = () => {
    setInput(prev => ({
      ...prev,
      baseCost: getInitialBaseCost()
    }));
  };

  return {
    input,
    updateInput,
    result,
    loadCurrentBuildPrice
  };
}
