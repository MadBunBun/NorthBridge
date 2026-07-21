import type { Product } from './ProductModel';

export interface SavedBuild {
  id: string;
  name: string;
  parts: Record<string, Product | null>;
  totalPrice: number;
  createdAt: string;
  notes?: string;
}

export interface CalculatorInput {
  baseCost: number;
  deliveryFee: number;
  taxRate: number; // percentage, e.g. 8.25
  customDiscount: number; // value or percentage
  discountType: 'fixed' | 'percentage';
  assemblyFee: number;
}

export interface CalculatorResult {
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
}
