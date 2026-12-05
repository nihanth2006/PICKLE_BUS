import { useAppStore } from '@/store/useAppStore';
import {
  CustomerProduct,
  ProductionBatch,
  QuotationRequest,
  SupplierIngredient,
} from '@/types';
import { b2bSupabaseRepository } from './b2bSupabaseRepository';
import { customerSupabaseRepository } from './customerSupabaseRepository';
import { manufacturerSupabaseRepository } from './manufacturerSupabaseRepository';

export { b2bSupabaseRepository, customerSupabaseRepository, manufacturerSupabaseRepository };

export const categoryRepository = {
  async list() {
    const remote = await customerSupabaseRepository.fetchCategories();
    if (remote && remote.length > 0) return remote;
    return useAppStore.getState().categories;
  },
};

export const productRepository = {
  async list(): Promise<CustomerProduct[]> {
    const remote = await customerSupabaseRepository.fetchPublicProducts();
    if (remote && remote.length > 0) {
      return remote;
    }
    return useAppStore.getState().customerProducts;
  },
  async getById(id: string): Promise<CustomerProduct | undefined> {
    const products = await this.list();
    return products.find((p) => p.id === id);
  },
};

export const inventoryRepository = {
  async listSupplierLots(): Promise<SupplierIngredient[]> {
    return useAppStore.getState().supplierIngredients;
  },
  async getSupplierLotById(id: string): Promise<SupplierIngredient | undefined> {
    return useAppStore.getState().supplierIngredients.find((i) => i.id === id);
  },
};

export const procurementRepository = {
  async listQuotations(): Promise<QuotationRequest[]> {
    return useAppStore.getState().quotations;
  },
};

export const productionRepository = {
  async listBatches(): Promise<ProductionBatch[]> {
    return useAppStore.getState().batches;
  },
  async getBatchById(id: string): Promise<ProductionBatch | undefined> {
    return useAppStore.getState().batches.find((b) => b.id === id);
  },
};
