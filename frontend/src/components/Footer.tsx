import React from 'react';
import { Link } from 'react-router-dom';

export const Footer: React.FC = () => {
  return (
    <footer className="mt-auto border-t border-gray-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-6 text-sm text-gray-500 sm:flex-row sm:px-6 lg:px-8">
        <p>© {new Date().getFullYear()} ShopFlow — Microservices E-Commerce Platform</p>
        <div className="flex items-center gap-6">
          <Link to="/products" className="hover:text-gray-900">
            Catalog
          </Link>
          <Link to="/orders" className="hover:text-gray-900">
            Orders
          </Link>
          <Link to="/notifications" className="hover:text-gray-900">
            Notifications
          </Link>
        </div>
      </div>
    </footer>
  );
};
