import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiClient } from '../api/client';
import { Cart } from '../types';
import { useAuth } from './AuthContext';

interface CartContextValue {
  cart: Cart | null;
  itemCount: number;
  loading: boolean;
  refreshCart: () => Promise<void>;
  addToCart: (productId: string, quantity: number) => Promise<void>;
  updateQuantity: (productId: string, quantity: number) => Promise<void>;
  removeItem: (productId: string) => Promise<void>;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, token } = useAuth();
  const [cart, setCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(false);

  const refreshCart = useCallback(async () => {
    if (!token || !user) {
      setCart(null);
      return;
    }
    setLoading(true);
    try {
      const res = await apiClient.get<Cart>('/cart');
      setCart(res.data);
    } catch {
      // ignore on initial load
    } finally {
      setLoading(false);
    }
  }, [token, user]);

  useEffect(() => {
    refreshCart();
  }, [refreshCart]);

  const addToCart = useCallback(
    async (productId: string, quantity: number) => {
      const existing = cart?.items.find((i) => i.productId === productId);
      const nextQty = (existing?.quantity || 0) + quantity;
      await apiClient.post('/cart/items', { productId, quantity: nextQty });
      await refreshCart();
    },
    [cart, refreshCart]
  );

  const updateQuantity = useCallback(
    async (productId: string, quantity: number) => {
      await apiClient.post('/cart/items', { productId, quantity: Math.max(0, quantity) });
      await refreshCart();
    },
    [refreshCart]
  );

  const removeItem = useCallback(
    async (productId: string) => {
      await apiClient.delete(`/cart/items/${productId}`);
      await refreshCart();
    },
    [refreshCart]
  );

  const itemCount = cart?.items.reduce((sum, i) => sum + i.quantity, 0) || 0;

  return (
    <CartContext.Provider
      value={{ cart, itemCount, loading, refreshCart, addToCart, updateQuantity, removeItem }}
    >
      {children}
    </CartContext.Provider>
  );
};

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
