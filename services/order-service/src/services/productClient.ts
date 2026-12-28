import axios, { AxiosInstance } from 'axios';
import { config } from '../config';

const client: AxiosInstance = axios.create({
  baseURL: config.services.productServiceUrl,
  timeout: config.httpTimeout,
});

export interface ProductInfo {
  id: string;
  name: string;
  sku: string;
  price: number;
  currency: string;
  active: boolean;
}

export interface BatchProductResponse {
  products: ProductInfo[];
}

export async function fetchProductsBatch(
  productIds: string[],
  correlationId: string,
  idempotencyKey: string
): Promise<ProductInfo[]> {
  const response = await client.post<BatchProductResponse>(
    '/internal/products/batch',
    { productIds },
    {
      headers: {
        'X-Internal-Token': config.internalServiceToken,
        'X-Correlation-Id': correlationId,
        'Idempotency-Key': idempotencyKey,
        'Content-Type': 'application/json',
      },
    }
  );

  return response.data.products;
}
