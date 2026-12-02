// What the public API sends. Hand-written until packages/shared exists.

export interface Bundle {
  quantity: number;
  priceKes: number;
  compareAtPriceKes: number | null;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  prices: Bundle[];
}

// What GET /track/:token sends: the order number and status only (Q43).
export interface TrackedOrder {
  orderNo: string;
  status: string;
}

export interface County {
  id: string;
  name: string;
}

export interface PlacedOrder {
  orderNo: string;
  // Null only for orders made before tracking existed (D49).
  trackingToken: string | null;
  status: string;
  totalKes: number;
  items: { productName: string; quantity: number; lineTotalKes: number }[];
}
