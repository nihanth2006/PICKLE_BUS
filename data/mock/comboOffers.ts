import { CartItem, CustomerProduct } from '@/types';
import { IMAGES } from './images';

export interface ComboOffer {
  id: string;
  title: string;
  description: string;
  items: { productId: string; name: string }[];
  originalPrice: number;
  offerPrice: number;
  savingsPercent: number;
}

export const COMBO_OFFERS: ComboOffer[] = [
  {
    id: 'combo-andhra-classics',
    title: 'Andhra Classics Combo Pack',
    description: 'A traditional trio of our most loved pickles',
    items: [
      { productId: 'prod-avakaya', name: 'Andhra Avakaya' },
      { productId: 'prod-gongura', name: 'Gongura Pickle' },
      { productId: 'prod-tomato', name: 'Tomato Pickle' },
    ],
    originalPrice: 849,
    offerPrice: 749,
    savingsPercent: 12,
  },
  {
    id: 'combo-tangy-favourites',
    title: 'Tangy Favourites Combo Pack',
    description: 'A tangy and flavourful mix for everyday meals',
    items: [
      { productId: 'prod-mango-thokku', name: 'Mango Thokku' },
      { productId: 'prod-lemon', name: 'Lemon Pickle' },
      { productId: 'prod-garlic', name: 'Garlic Pickle' },
    ],
    originalPrice: 879,
    offerPrice: 749,
    savingsPercent: 15,
  },
];

export function getComboOffer(id: string): ComboOffer | undefined {
  return COMBO_OFFERS.find((offer) => offer.id === id);
}

export function createComboCartItem(
  offer: ComboOffer,
  products: CustomerProduct[]
): CartItem {
  const firstProduct = products.find((product) => product.id === offer.items[0].productId);

  return {
    productId: offer.id,
    name: offer.title,
    maker: 'PicklePro Combo Offers',
    sizeLabel: '3 × 250 g jars',
    unitPrice: offer.offerPrice,
    quantity: 1,
    image: firstProduct?.image ?? IMAGES.pickleJar,
  };
}
