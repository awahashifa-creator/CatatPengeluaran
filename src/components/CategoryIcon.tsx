import React from 'react';
import {
  Utensils,
  Car,
  ShoppingBag,
  Receipt,
  Gamepad2,
  HeartPulse,
  GraduationCap,
  CircleEllipsis,
  LucideProps,
} from 'lucide-react';
import { ExpenseCategory } from '../types';

interface CategoryIconProps extends LucideProps {
  category: ExpenseCategory | string;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({ category, ...props }) => {
  switch (category) {
    case 'Makanan & Minuman':
      return <Utensils {...props} />;
    case 'Transportasi':
      return <Car {...props} />;
    case 'Belanja':
      return <ShoppingBag {...props} />;
    case 'Tagihan & Utilitas':
      return <Receipt {...props} />;
    case 'Hiburan':
      return <Gamepad2 {...props} />;
    case 'Kesehatan':
      return <HeartPulse {...props} />;
    case 'Pendidikan':
      return <GraduationCap {...props} />;
    default:
      return <CircleEllipsis {...props} />;
  }
};
