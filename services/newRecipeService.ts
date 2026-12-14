import { ALL_56_PICKLES } from '@/data/mock/pickleList';
import { CustomerProduct } from '@/types';

export interface RecipeIngredient {
  id: string;
  name: string;
  category: 'Meat' | 'Vegetable' | 'Oil' | 'Spice' | 'Seasoning' | 'Preservative';
  quantity: number;
  unit: 'kg' | 'g' | 'L' | 'ml';
  qualityGrade: string;
  specification: string;
  mandatory: boolean;
  allergenInfo: string;
  oilType?: string; // e.g. Groundnut oil, Sesame oil
}

export interface RecipeVersion {
  versionNumber: string; // e.g. '1.0'
  recipeName: string;
  ingredients: RecipeIngredient[];
  preparationInstructions: string[];
  preservationRequirements: {
    method: string;
    durationDays: number;
    storageConditions: string;
    shelfLifeMonths: number;
  };
  expectedYieldKg: number;
  batchSizeKg: number;
  preparationDurationHours: number;
  status: 'Draft' | 'Pending Approval' | 'Approved' | 'Active' | 'Archived' | 'Rejected';
  createdBy: string;
  createdDate: string;
  modificationReason: string;
  approvedBy?: string;
  approvalDate?: string;
}

export interface PickleRecipeRecord {
  productId: string;
  pickleName: string;
  category: string;
  recipeId: string;
  currentVersion: string;
  versions: RecipeVersion[];
  hasRecipe: boolean;
}

// In-memory or store-backed recipe management for all 56 pickles
export class NewRecipeService {
  private recipes: Map<string, PickleRecipeRecord> = new Map();

  constructor() {
    this.initializeDefaultRecipes();
  }

  private initializeDefaultRecipes() {
    for (const pickle of ALL_56_PICKLES) {
      // Provide default recipe for key items or generic robust template for all 56
      const isChicken = pickle.id.includes('chicken') || pickle.name.toLowerCase().includes('chicken');
      const isLemon = pickle.id.includes('lemon') || pickle.name.toLowerCase().includes('lemon');
      
      const defaultIngredients: RecipeIngredient[] = isChicken ? [
        { id: 'ing-1', name: 'Fresh Chicken (Boneless/Bone-in)', category: 'Meat', quantity: 10, unit: 'kg', qualityGrade: 'Grade A Export', specification: 'Cleaned, dressed & cubed', mandatory: true, allergenInfo: 'Contains poultry protein' },
        { id: 'ing-2', name: 'Cold-Pressed Groundnut Oil', category: 'Oil', quantity: 3.5, unit: 'L', qualityGrade: 'First cold pressed', specification: 'Pure groundnut oil, low acidity', mandatory: true, allergenInfo: 'Peanut allergen', oilType: 'Groundnut oil' },
        { id: 'ing-3', name: 'Byadgi Red Chilli Powder', category: 'Spice', quantity: 1.2, unit: 'kg', qualityGrade: 'Premium vibrant red', specification: 'Fine grind, sun-dried', mandatory: true, allergenInfo: 'None' },
        { id: 'ing-4', name: 'Garlic Paste', category: 'Vegetable', quantity: 1.0, unit: 'kg', qualityGrade: 'Fresh farm garlic', specification: 'Pureed without water', mandatory: true, allergenInfo: 'Allium' },
        { id: 'ing-5', name: 'Ginger Paste', category: 'Vegetable', quantity: 0.8, unit: 'kg', qualityGrade: 'Tender ginger root', specification: 'Pureed fresh', mandatory: true, allergenInfo: 'None' },
        { id: 'ing-6', name: 'Iodized Salt', category: 'Seasoning', quantity: 1.1, unit: 'kg', qualityGrade: 'Food grade refined', specification: 'Fine crystals', mandatory: true, allergenInfo: 'None' },
        { id: 'ing-7', name: 'Turmeric Powder', category: 'Spice', quantity: 0.15, unit: 'kg', qualityGrade: 'Alleppey turmeric 5% curcumin', specification: 'Pure powder', mandatory: true, allergenInfo: 'None' },
      ] : [
        { id: 'ing-1', name: `${pickle.name} Core Produce`, category: 'Vegetable', quantity: 12, unit: 'kg', qualityGrade: 'Grade A Handpicked', specification: 'Freshly harvested', mandatory: true, allergenInfo: 'None' },
        { id: 'ing-2', name: 'Sesame Oil / Groundnut Oil', category: 'Oil', quantity: 3.0, unit: 'L', qualityGrade: 'Pure edible grade', specification: 'Cold-pressed', mandatory: true, allergenInfo: 'Sesame/Nut', oilType: 'Sesame oil' },
        { id: 'ing-3', name: 'Red Chilli Powder', category: 'Spice', quantity: 1.0, unit: 'kg', qualityGrade: 'Standard grade', specification: 'Sun-dried', mandatory: true, allergenInfo: 'None' },
        { id: 'ing-4', name: 'Rock Salt / Iodized Salt', category: 'Seasoning', quantity: 1.5, unit: 'kg', qualityGrade: 'Pure salt', specification: 'Cleaned', mandatory: true, allergenInfo: 'None' },
        { id: 'ing-5', name: 'Fenugreek & Mustard Seeds', category: 'Spice', quantity: 0.3, unit: 'kg', qualityGrade: 'Cleaned whole seeds', specification: 'Roasted & powdered', mandatory: true, allergenInfo: 'None' },
      ];

      const recipeId = `REC-${pickle.id.toUpperCase().replace('PROD-', '')}-001`;
      
      this.recipes.set(pickle.id, {
        productId: pickle.id,
        pickleName: pickle.name,
        category: pickle.category,
        recipeId,
        currentVersion: '1.0',
        hasRecipe: true,
        versions: [
          {
            versionNumber: '1.0',
            recipeName: `Traditional ${pickle.name} Recipe`,
            ingredients: defaultIngredients,
            preparationInstructions: [
              '1. Inspect and sanitize all raw ingredients according to FSSAI guidelines.',
              '2. Prepare core produce and spices in temperature-controlled hygienic prep bays.',
              '3. Heat approved oil variety to precise curing temperature and infuse aromatics.',
              '4. Mix ingredients under strict moisture-control conditions.',
              '5. Cure for stipulated maturation duration before packaging into sterilized food-grade glass jars.'
            ],
            preservationRequirements: {
              method: 'Natural oil immersion and high-salinity preservation',
              durationDays: 14,
              storageConditions: 'Cool, dry ambient temperature away from direct sunlight',
              shelfLifeMonths: 12,
            },
            expectedYieldKg: 15,
            batchSizeKg: 20,
            preparationDurationHours: 6,
            status: 'Approved',
            createdBy: 'Master Chef K. Narayana',
            createdDate: '2026-01-15',
            modificationReason: 'Initial verified master recipe',
            approvedBy: 'QA Supervisor V. Rao',
            approvalDate: '2026-01-18',
          }
        ]
      });
    }
  }

  public getAllRecipes(): PickleRecipeRecord[] {
    return Array.from(this.recipes.values());
  }

  public getRecipeByProductId(productId: string): PickleRecipeRecord | null {
    return this.recipes.get(productId) ?? null;
  }

  public saveRecipeVersion(productId: string, newVersion: RecipeVersion): boolean {
    const rec = this.recipes.get(productId);
    if (!rec) return false;
    rec.versions.unshift(newVersion);
    rec.currentVersion = newVersion.versionNumber;
    rec.hasRecipe = true;
    this.recipes.set(productId, rec);
    return true;
  }

  public createRecipeDraft(productId: string, pickleName: string, category: string): PickleRecipeRecord {
    const existing = this.recipes.get(productId);
    if (existing) return existing;

    const recipeId = `REC-${productId.toUpperCase().replace('PROD-', '')}-001`;
    const newRecord: PickleRecipeRecord = {
      productId,
      pickleName,
      category,
      recipeId,
      currentVersion: '1.0',
      hasRecipe: true,
      versions: [
        {
          versionNumber: '1.0',
          recipeName: `Draft Recipe for ${pickleName}`,
          ingredients: [
            { id: 'ing-1', name: 'Main Produce', category: 'Vegetable', quantity: 10, unit: 'kg', qualityGrade: 'Standard', specification: 'Fresh', mandatory: true, allergenInfo: 'None' }
          ],
          preparationInstructions: ['1. Initial draft preparation steps.'],
          preservationRequirements: { method: 'Standard oil seal', durationDays: 7, storageConditions: 'Cool dry place', shelfLifeMonths: 6 },
          expectedYieldKg: 10,
          batchSizeKg: 12,
          preparationDurationHours: 4,
          status: 'Draft',
          createdBy: 'Manufacturer Staff',
          createdDate: new Date().toISOString().split('T')[0],
          modificationReason: 'Initial draft creation',
        }
      ]
    };
    this.recipes.set(productId, newRecord);
    return newRecord;
  }
}

export const newRecipeService = new NewRecipeService();
