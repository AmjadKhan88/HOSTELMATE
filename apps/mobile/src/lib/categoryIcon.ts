import type { Ionicons } from '@expo/vector-icons';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

const CATEGORY_ICONS: Record<string, IoniconName> = {
  leaf: 'leaf-outline',
  beef: 'restaurant-outline',
  drumstick: 'fast-food-outline',
  grain: 'nutrition-outline',
  wheat: 'nutrition-outline',
  droplet: 'water-outline',
  flame: 'flame-outline',
  milk: 'cafe-outline',
  bread: 'pizza-outline',
  apple: 'nutrition-outline',
  fire: 'flame-outline',
  water: 'water-outline',
  sparkles: 'sparkles-outline',
  'shopping-bag': 'bag-handle-outline',
  pricetag: 'pricetag-outline',
  cart: 'cart-outline',
  home: 'home-outline',
  car: 'car-outline',
  wifi: 'wifi-outline',
  medical: 'medkit-outline',
  electricity: 'flash-outline',
  cleaning: 'sparkles-outline',
  utensils: 'restaurant-outline',
  groceries: 'basket-outline',
  other: 'ellipsis-horizontal-circle-outline',
};

export function categoryIconName(icon?: string | null): IoniconName {
  if (!icon) return 'pricetag-outline';
  if (icon in CATEGORY_ICONS) return CATEGORY_ICONS[icon]!;
  if (icon.endsWith('-outline') || icon.endsWith('-sharp')) return icon as IoniconName;
  return 'pricetag-outline';
}
